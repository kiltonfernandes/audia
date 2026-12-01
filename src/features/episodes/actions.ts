"use server";

import { and, asc, eq, gte, max } from "drizzle-orm";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { editorialRunKind, editorialTraceId, editorialTraces, enqueueEditorialEpisodes, getEditorialSettings } from "@/server/ai/editorial-buffer-store";
import { startEditorialBuffer } from "@/server/ai/start-editorial-buffer";
import { db } from "@/server/db";
import { episodeAssets, episodePublications, episodeResearch, episodeStageHistory, episodes, programBlocks, programs } from "@/server/db/schema";
import type { ActionResult } from "@/features/programs/actions";
import { getProductionDates } from "./production-schedule";
import { episodeTitle, genreFromFactSheet, syncPautaTitle, titleUsesGenre } from "./episode-title";

const episodeInput = z.object({
  programId: z.string().uuid(),
  topicType: z.enum(["album", "news"]),
  band: z.string().trim().max(200).default(""),
  album: z.string().trim().max(200).default(""),
  news: z.string().trim().max(5000).default(""),
  newsUrl: z.union([z.literal(""), z.url().refine((value) => /^https?:\/\//i.test(value))]).default(""),
});

const editableEpisode = episodeInput.omit({ programId: true }).extend({
  id: z.uuid(),
  productionDate: z.iso.date(),
});

export async function updateEpisodeDetails(raw: z.infer<typeof editableEpisode>): Promise<ActionResult<{ title: string }>> {
  const parsed = editableEpisode.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Confira os dados do episódio." };
  const { id, topicType, band, album, news, newsUrl, productionDate } = parsed.data;
  const hasTopic = topicType === "album" ? band && album : news;
  if (!hasTopic) return { ok: false, error: "Preencha o tema do episódio." };
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };

  const result = await db.transaction<ActionResult<{ title: string; queueProgram?: string }>>(async (tx) => {
    const [row] = await tx.select({ episode: episodes, program: programs }).from(episodes)
      .innerJoin(programs, eq(episodes.programId, programs.id))
      .where(and(eq(episodes.id, id), eq(episodes.ownerId, ownerId))).limit(1);
    if (!row) return { ok: false, error: "Episódio não encontrado." };
    if (productionDate !== row.episode.productionDate) {
      const [spotify] = await tx.select({ url: episodePublications.url }).from(episodePublications)
        .where(and(eq(episodePublications.episodeId, id), eq(episodePublications.platform, "spotify"))).limit(1);
      if (spotify?.url) return { ok: false, error: "Este episódio tem um link do Spotify. Atualize a publicação antes de mudar a data." };
      const weekday = new Date(`${productionDate}T12:00:00Z`).getUTCDay();
      if (productionDate < row.program.startDate || !row.program.weekdays.includes(weekday)) {
        return { ok: false, error: "Escolha uma data a partir do início e dentro da frequência do programa." };
      }
    }
    const settings = await getEditorialSettings(row.program.id, tx);
    const [research] = titleUsesGenre(settings.titleTemplate)
      ? await tx.select({ factSheet: episodeResearch.factSheet }).from(episodeResearch).where(eq(episodeResearch.episodeId, id)).limit(1)
      : [];
    const topic = {
      topicType,
      band: topicType === "album" ? band : null,
      album: topicType === "album" ? album : null,
      news: topicType === "news" ? news : null,
      newsUrl: topicType === "news" ? newsUrl || null : null,
    };
    const title = episodeTitle(settings.titleTemplate, {
      ...topic, programName: row.program.name, productionDate, episodeNumber: row.episode.episodeNumber,
      genre: research ? genreFromFactSheet(research.factSheet) : "",
    });
    const changed = Object.entries(topic).some(([key, value]) => row.episode[key as keyof typeof topic] !== value);
    await tx.update(episodes).set({
      ...topic, productionDate,
      title,
      pautaDocument: syncPautaTitle(row.episode.pautaDocument, row.episode.title, title),
      updatedAt: new Date(),
    }).where(eq(episodes.id, id));
    const automation = changed && settings.autoGenerate;
    if (automation) {
      await enqueueEditorialEpisodes(tx, [id], true);
    } else if (changed) {
      const [existing] = await tx.select({ id: editorialTraces.traceId }).from(editorialTraces)
        .where(eq(editorialTraces.traceId, editorialTraceId(id)));
      if (existing) await enqueueEditorialEpisodes(tx, [id], true);
    }
    return { ok: true, data: { title, queueProgram: automation ? row.program.id : undefined } };
  });
  if (result.ok && result.data?.queueProgram) await startEditorialBuffer(ownerId, result.data.queueProgram);
  return result;
}

const createEpisodeInput = episodeInput.extend({ timeZone: z.string().min(1).max(100) });
export type CreateEpisodeInput = z.infer<typeof createEpisodeInput>;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ScheduledTopic = Omit<z.infer<typeof episodeInput>, "programId"> & { productionDate: string; coverUrl?: string };
type CreatedEpisode = { id: string; title: string; number: number; pauta: string; productionDate: string; queued: boolean };

async function occupiedProductionDates(tx: Transaction, programId: string, from: string) {
  const scheduled = await tx.select({ date: episodes.productionDate }).from(episodes)
    .where(and(eq(episodes.programId, programId), gte(episodes.productionDate, from)));
  return new Set(scheduled.map((item) => item.date));
}

async function insertEpisodes(tx: Transaction, program: typeof programs.$inferSelect, topics: ScheduledTopic[]) {
  const [number] = await tx.select({ last: max(episodes.episodeNumber) }).from(episodes).where(eq(episodes.programId, program.id));
  const blocks = await tx.select().from(programBlocks).where(eq(programBlocks.programId, program.id)).orderBy(asc(programBlocks.position));
  const { autoGenerate, titleTemplate } = await getEditorialSettings(program.id, tx);
  const now = new Date();
  const rows = topics.map((input, index) => {
    const episodeNumber = (number?.last ?? 0) + index + 1;
    const theme = input.topicType === "album" ? `${input.band} — ${input.album}` : `Notícia: ${input.news}`;
    const title = episodeTitle(titleTemplate, {
      programName: program.name, episodeNumber, productionDate: input.productionDate,
      band: input.topicType === "album" ? input.band : null,
      album: input.topicType === "album" ? input.album : null,
      news: input.topicType === "news" ? input.news : null,
    });
    const pautaDocument = [
      `# ${title}`,
      `Tema: ${theme}`,
      "",
      ...(program.intro ? ["## Segway de abertura", program.intro, ""] : []),
      ...blocks.flatMap((block, position) => [`## ${String(position + 1).padStart(2, "0")} · ${block.title}`, block.prompt, ""]),
      ...(program.outro ? ["## Segway de encerramento", program.outro] : []),
    ].join("\n");
    return {
      id: crypto.randomUUID(),
      ownerId: program.ownerId,
      programId: program.id,
      episodeNumber,
      topicType: input.topicType,
      band: input.topicType === "album" ? input.band : null,
      album: input.topicType === "album" ? input.album : null,
      news: input.topicType === "news" ? input.news : null,
      newsUrl: input.topicType === "news" ? input.newsUrl || null : null,
      productionDate: input.productionDate,
      title,
      pautaDocument,
      createdAt: now,
      updatedAt: now,
    };
  });
  await tx.insert(episodes).values(rows);
  await tx.insert(episodeStageHistory).values(rows.map((row) => ({
    id: crypto.randomUUID(), episodeId: row.id, stage: "pauta" as const, position: 0, enteredAt: now,
  })));
  const covers = rows.flatMap((row, index) => {
    const url = topics[index].coverUrl;
    return url ? [{ id: crypto.randomUUID(), episodeId: row.id, kind: "cover" as const, url, createdAt: now, updatedAt: now }] : [];
  });
  if (covers.length) await tx.insert(episodeAssets).values(covers);
  if (autoGenerate) await enqueueEditorialEpisodes(tx, rows.map(({ id }) => id));
  return { rows, queued: autoGenerate };
}

export async function createEpisode(raw: CreateEpisodeInput): Promise<ActionResult<CreatedEpisode>> {
  const parsed = createEpisodeInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Confira os dados do episódio." };
  const input = parsed.data;
  if (input.topicType === "album" && (!input.band || !input.album)) {
    return { ok: false, error: "Informe a banda e o álbum para montar a pauta." };
  }
  if (input.topicType === "news" && !input.news) {
    return { ok: false, error: "Informe o assunto da notícia para montar a pauta." };
  }

  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  let today: string;
  try {
    today = new Intl.DateTimeFormat("sv-SE", { timeZone: input.timeZone, dateStyle: "short" }).format(new Date());
  } catch {
    return { ok: false, error: "O fuso horário informado é inválido." };
  }

  const result = await db.transaction<ActionResult<CreatedEpisode>>(async (tx) => {
    const [program] = await tx.select().from(programs).where(and(eq(programs.id, input.programId), eq(programs.ownerId, ownerId))).limit(1);
    if (!program) return { ok: false, error: "O programa selecionado não está disponível." };
    const occupied = await occupiedProductionDates(tx, program.id, today);
    const [productionDate] = getProductionDates(program, today, occupied, 1);
    if (!productionDate) return { ok: false, error: "O programa não tem uma próxima data de produção disponível." };
    const { rows: [row], queued } = await insertEpisodes(tx, program, [{ ...input, productionDate }]);
    return { ok: true, data: { id: row.id, title: row.title, number: row.episodeNumber, pauta: row.pautaDocument, productionDate: row.productionDate, queued } };
  });
  if (result.ok && result.data?.queued) await startEditorialBuffer(ownerId, input.programId);
  return result;
}

const batchInput = z.object({
  programId: z.uuid(),
  startDate: z.iso.date(),
  albums: z.array(z.object({
    band: z.string().trim().min(1).max(200),
    album: z.string().trim().min(1).max(200),
    coverUrl: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]).optional(),
  })).min(1).max(50),
});

export async function createAlbumBatch(raw: z.infer<typeof batchInput>): Promise<ActionResult<{ count: number; firstDate: string }>> {
  const parsed = batchInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Confira as bandas, os álbuns e os links de capa. O limite é de 50 por vez." };
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };

  const { programId, startDate, albums } = parsed.data;
  const result = await db.transaction<ActionResult<{ count: number; firstDate: string; queued: boolean }>>(async (tx) => {
    const [program] = await tx.select().from(programs).where(and(eq(programs.id, programId), eq(programs.ownerId, ownerId))).limit(1);
    if (!program?.weekdays.length) return { ok: false, error: "Selecione um programa com frequência semanal." };
    const occupied = await occupiedProductionDates(tx, programId, startDate);
    const dates = getProductionDates(program, startDate, occupied, albums.length);
    if (dates.length < albums.length) return { ok: false, error: "Escolha uma data inicial mais próxima." };
    const topics: ScheduledTopic[] = albums.map((album, index) => ({
      ...album, productionDate: dates[index], topicType: "album", news: "", newsUrl: "",
    }));
    const { rows, queued } = await insertEpisodes(tx, program, topics);
    return { ok: true, data: { count: rows.length, firstDate: rows[0].productionDate, queued } };
  });
  if (result.ok && result.data?.queued) await startEditorialBuffer(ownerId, programId);
  return result;
}

const stageOrder = ["pauta", "recording", "editing", "publication", "done"] as const;

export async function completeCurrentStage(episodeId: string, expectedStage: typeof stageOrder[number]): Promise<ActionResult<{ nextStage: string }>> {
  if (!z.uuid().safeParse(episodeId).success || !z.enum(stageOrder).safeParse(expectedStage).success) {
    return { ok: false, error: "Confira o episódio e a etapa." };
  }
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  const result = await db.transaction<ActionResult<{ nextStage: string; queueProgram?: string }>>(async (tx) => {
    const [episode] = await tx.select().from(episodes).where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId))).limit(1);
    if (!episode) return { ok: false, error: "Episódio não encontrado." };
    const currentStage = episode.currentStage;
    if (currentStage !== expectedStage) return { ok: false, error: "A etapa já mudou. Atualize a ficha." };
    const position = stageOrder.indexOf(currentStage);
    if (currentStage === "done" || position < 0 || position >= stageOrder.length - 1) return { ok: false, error: "Todas as etapas já foram concluídas." };

    const now = new Date();
    await tx.update(episodeStageHistory)
      .set({ completedAt: now })
      .where(and(eq(episodeStageHistory.episodeId, episode.id), eq(episodeStageHistory.stage, currentStage)));
    const nextStage = stageOrder[position + 1];
    await tx.update(episodes).set({ currentStage: nextStage, updatedAt: now }).where(eq(episodes.id, episode.id));
    if (nextStage !== "done") {
      await tx.insert(episodeStageHistory).values({
        id: crypto.randomUUID(), episodeId: episode.id, stage: nextStage, position: position + 1, enteredAt: now, completedAt: null,
      });
    }
    const refill = currentStage === "recording" && (await getEditorialSettings(episode.programId, tx)).autoGenerate;
    return { ok: true, data: { nextStage, queueProgram: refill ? episode.programId : undefined } };
  });
  if (result.ok && result.data?.queueProgram) await startEditorialBuffer(ownerId, result.data.queueProgram);
  return result;
}

export async function deleteEpisode(episodeId: string): Promise<ActionResult> {
  const ownerId = await getCurrentUserId();
  if (!ownerId || !z.uuid().safeParse(episodeId).success) return { ok: false, error: "Episódio indisponível." };

  const removed = await db.transaction(async (tx) => {
    const [episode] = await tx.delete(episodes).where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId)))
      .returning({ programId: episodes.programId });
    if (!episode) return null;
    await tx.delete(editorialTraces)
      .where(and(eq(editorialTraces.traceId, editorialTraceId(episodeId)), eq(editorialTraces.runKind, editorialRunKind)));
    return { ...episode, ...(await getEditorialSettings(episode.programId, tx)) };
  });
  if (!removed) return { ok: false, error: "Episódio não encontrado." };
  if (removed.autoGenerate) await startEditorialBuffer(ownerId, removed.programId);
  return { ok: true };
}
