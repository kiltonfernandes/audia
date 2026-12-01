"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { editorialRunKind, editorialTraceId, editorialTraces, getEditorialSettings } from "@/server/ai/editorial-buffer-store";
import { startEditorialBuffer } from "@/server/ai/start-editorial-buffer";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { episodes } from "@/server/db/schema";

export async function retryEditorialJob(episodeId: string) {
  const ownerId = await getCurrentUserId();
  if (!ownerId || !z.uuid().safeParse(episodeId).success) return { ok: false as const, error: "Episódio indisponível." };
  const [episode] = await db.select({ programId: episodes.programId }).from(episodes)
    .where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId)));
  if (!episode) return { ok: false as const, error: "Episódio indisponível." };
  if (!(await getEditorialSettings(episode.programId)).autoGenerate) {
    return { ok: false as const, error: "Ative a produção automática no programa para retomar." };
  }
  const [queued] = await db.update(editorialTraces).set({ status: "queued", result: null, finishedAt: null })
    .where(and(eq(editorialTraces.traceId, editorialTraceId(episodeId)), eq(editorialTraces.runKind, editorialRunKind), eq(editorialTraces.status, "failed")))
    .returning({ id: editorialTraces.traceId });
  if (!queued) return { ok: false as const, error: "A etapa já foi atualizada. Reabra a ficha para conferir." };
  await startEditorialBuffer(ownerId, episode.programId);
  return { ok: true as const };
}
