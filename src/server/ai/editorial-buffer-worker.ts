import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { draftEditorialText, generateEpisodePauta, generateEpisodeResearch } from "@/features/episodes/ai-actions";
import { hasUnrecordedPauta } from "@/features/episodes/editorial-buffer-types";
import type { OpenRouterProgress, OpenRouterResult } from "@/features/integrations/openrouter-progress-types";
import { db } from "@/server/db";
import { episodeResearch, episodes } from "@/server/db/schema";
import { editorialJob, editorialRunKind, editorialTraceId, editorialTraces, getEditorialSettings } from "./editorial-buffer-store";

const leaseMs = 125_000;

async function claimStep(ownerId: string, programId: string, token: string) {
  return db.transaction(async (tx) => {
    const settings = await getEditorialSettings(programId, tx);
    if (!settings.autoGenerate) return null;
    const rows = await tx.select({ episodeId: episodes.id, stage: episodes.currentStage, trace: editorialTraces })
      .from(episodes).leftJoin(editorialTraces, and(eq(editorialTraces.itemId, episodes.id), eq(editorialTraces.runKind, editorialRunKind)))
      .where(and(eq(episodes.ownerId, ownerId), eq(episodes.programId, programId)))
      .orderBy(asc(episodes.productionDate), asc(episodes.episodeNumber));
    const now = new Date();
    const live = rows.find(({ trace }) => trace?.status === "running" && now.getTime() - trace.startedAt.getTime() < leaseMs);
    if (live && live.trace?.env !== token) return null;
    const active = rows.filter(({ trace }) => trace?.status === "queued" || trace?.status === "running");
    const ready = rows.filter(({ stage, trace }) => hasUnrecordedPauta(stage, trace ? editorialJob(trace) : undefined)).length;
    const candidate = live ?? active.find(({ trace }) => trace && (trace.operation !== "research" || editorialJob(trace).force))
      ?? (settings.bufferTarget === 0 || ready < settings.bufferTarget
        ? active.find(({ stage }) => stage === "pauta" || stage === "recording")
        : undefined);
    const taken = candidate?.trace;
    if (!candidate || !taken) return null;

    await tx.update(editorialTraces).set({ status: "running", env: token, startedAt: now })
      .where(eq(editorialTraces.traceId, taken.traceId));
    return { id: candidate.episodeId, revision: taken.build, job: editorialJob(taken) };
  });
}

export async function processEditorialStep(ownerId: string, programId: string, token: string) {
  const current = await claimStep(ownerId, programId, token);
  if (!current) return false;
  const { id, job } = current;
  const progress: OpenRouterProgress = { signal: AbortSignal.timeout(110_000), report: () => {} };
  const [original] = await db.select().from(episodes).where(and(eq(episodes.id, id), eq(episodes.ownerId, ownerId)));
  if (!original) return true;
  const [saved] = job.step === "research" ? await db.select().from(episodeResearch)
    .where(eq(episodeResearch.episodeId, id)) : [];
  let result: OpenRouterResult;
  switch (job.step) {
    case "research": {
      const inputs = job.force ? { editorialDirection: saved?.editorialDirection } : saved ?? {};
      result = await generateEpisodeResearch(ownerId, { kind: "research", episodeId: id, inputs }, progress);
      break;
    }
    case "pauta":
      result = await generateEpisodePauta(ownerId, id, progress);
      break;
    case "description":
      result = await draftEditorialText(ownerId, id, "description", progress);
      break;
  }

  await db.transaction(async (tx) => {
    const [trace] = await tx.select().from(editorialTraces)
      .where(and(eq(editorialTraces.traceId, editorialTraceId(id)), eq(editorialTraces.runKind, editorialRunKind)));
    if (!trace || trace.build !== current.revision || trace.env !== token || trace.status !== "running") return;
    const now = new Date();
    async function fail(error: string) {
      await tx.update(editorialTraces).set({ status: "failed", env: null, result: { error }, finishedAt: now })
        .where(eq(editorialTraces.traceId, editorialTraceId(id)));
    }
    if (!result.ok || !result.data) {
      await fail(result.ok ? "O modelo retornou uma resposta vazia." : result.error);
      return;
    }

    if (job.step === "research") {
      const [latest] = await tx.select({ updatedAt: episodeResearch.updatedAt }).from(episodeResearch)
        .where(eq(episodeResearch.episodeId, id));
      if (latest?.updatedAt.getTime() !== saved?.updatedAt.getTime()) {
        await fail("A pesquisa foi editada durante a geração. Confira o conteúdo antes de retomar.");
        return;
      }
      const updatedAt = new Date(Math.max(now.getTime(), (latest?.updatedAt.getTime() ?? 0) + 1));
      const values = { researchNotes: result.data.content, sources: result.data.sources?.join("\n") ?? "", updatedAt };
      await tx.insert(episodeResearch).values({ episodeId: id, ...values })
        .onConflictDoUpdate({ target: episodeResearch.episodeId, set: values });
    } else {
      const field = job.step === "pauta" ? "pautaDocument" : "descriptionHtml";
      const [updated] = await tx.update(episodes).set({ [field]: result.data.content, updatedAt: now })
        .where(and(eq(episodes.id, id), eq(episodes.ownerId, ownerId), eq(episodes[field], original[field])))
        .returning({ id: episodes.id });
      if (!updated) {
        await fail("O rascunho foi editado durante a geração. Confira o conteúdo antes de retomar.");
        return;
      }
    }
    const next = job.step === "research" ? "pauta" : "description";
    const ready = job.step === "description";
    await tx.update(editorialTraces).set({
      operation: next, status: ready ? "ready" : "queued", env: null, finishedAt: ready ? now : null,
    }).where(eq(editorialTraces.traceId, trace.traceId));
  });
  return true;
}
