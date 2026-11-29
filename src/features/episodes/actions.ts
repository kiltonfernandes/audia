"use server";

import { and, asc, eq, max } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { episodeStageHistory, episodes, programBlocks, programs } from "@/server/db/schema";
import type { ActionResult } from "@/features/programs/actions";

const episodeInput = z.object({
  programId: z.string().uuid(),
  topicType: z.enum(["album", "news"]),
  band: z.string().trim().max(200).default(""),
  album: z.string().trim().max(200).default(""),
  news: z.string().trim().max(5000).default(""),
  newsUrl: z.union([z.literal(""), z.url().refine((value) => /^https?:\/\//i.test(value))]).default(""),
  productionDate: z.iso.date(),
});

export type CreateEpisodeInput = z.infer<typeof episodeInput>;

async function currentUserId() {
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function createEpisode(raw: CreateEpisodeInput): Promise<ActionResult<{ id: string; title: string; number: number }>> {
  const parsed = episodeInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Confira os dados do episódio." };
  const input = parsed.data;
  if (input.topicType === "album" && (!input.band || !input.album)) {
    return { ok: false, error: "Informe a banda e o álbum para montar a pauta." };
  }
  if (input.topicType === "news" && !input.news) {
    return { ok: false, error: "Informe o assunto da notícia para montar a pauta." };
  }

  const ownerId = await currentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  const [program] = await db.select().from(programs).where(and(eq(programs.id, input.programId), eq(programs.ownerId, ownerId))).limit(1);
  if (!program) return { ok: false, error: "O programa selecionado não está disponível." };
  const weekday = new Date(`${input.productionDate}T12:00:00Z`).getUTCDay();
  if (input.productionDate < program.startDate || !program.weekdays.includes(weekday)) {
    return { ok: false, error: "Escolha uma data posterior ao início e dentro da frequência do programa." };
  }

  const [numberResult] = await db.select({ last: max(episodes.episodeNumber) }).from(episodes).where(eq(episodes.programId, program.id));
  const episodeNumber = (numberResult?.last ?? 0) + 1;
  const theme = input.topicType === "album" ? `${input.band} — ${input.album}` : `Notícia: ${input.news}`;
  const title = `${program.name} · Ep. ${String(episodeNumber).padStart(2, "0")} — ${theme}`;
  const blocks = await db.select().from(programBlocks).where(eq(programBlocks.programId, program.id)).orderBy(asc(programBlocks.position));
  const pauta = [
    `# ${title}`,
    `Tema: ${theme}`,
    "",
    ...(program.intro ? ["## Segway de abertura", program.intro, ""] : []),
    ...blocks.flatMap((block, index) => [`## ${String(index + 1).padStart(2, "0")} · ${block.title}`, block.prompt, ""]),
    ...(program.outro ? ["## Segway de encerramento", program.outro] : []),
  ].join("\n");
  const now = new Date();
  const id = crypto.randomUUID();
  await db.insert(episodes).values({
    id,
    ownerId,
    programId: program.id,
    episodeNumber,
    topicType: input.topicType,
    band: input.topicType === "album" ? input.band : null,
    album: input.topicType === "album" ? input.album : null,
    news: input.topicType === "news" ? input.news : null,
    newsUrl: input.topicType === "news" ? input.newsUrl || null : null,
    title,
    productionDate: input.productionDate,
    currentStage: "pauta",
    pautaDocument: pauta,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(episodeStageHistory).values({
    id: crypto.randomUUID(),
    episodeId: id,
    stage: "pauta",
    position: 0,
    enteredAt: now,
    completedAt: null,
  });
  return { ok: true, data: { id, title, number: episodeNumber } };
}

const stageOrder = ["pauta", "recording", "editing", "publication", "done"] as const;

export async function completeCurrentStage(episodeId: string): Promise<ActionResult<{ nextStage: string }>> {
  if (!z.string().uuid().safeParse(episodeId).success) return { ok: false, error: "Episódio inválido." };
  const ownerId = await currentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  const [episode] = await db.select().from(episodes).where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId))).limit(1);
  if (!episode) return { ok: false, error: "Episódio não encontrado." };
  const currentStage = episode.currentStage;
  const position = stageOrder.indexOf(currentStage);
  if (currentStage === "done" || position < 0 || position >= stageOrder.length - 1) return { ok: false, error: "Todas as etapas já foram concluídas." };

  const now = new Date();
  await db.update(episodeStageHistory)
    .set({ completedAt: now })
    .where(and(eq(episodeStageHistory.episodeId, episode.id), eq(episodeStageHistory.stage, currentStage)));
  const nextStage = stageOrder[position + 1];
  await db.update(episodes).set({ currentStage: nextStage, updatedAt: now }).where(eq(episodes.id, episode.id));
  if (nextStage !== "done") {
    await db.insert(episodeStageHistory).values({
      id: crypto.randomUUID(),
      episodeId: episode.id,
      stage: nextStage,
      position: position + 1,
      enteredAt: now,
      completedAt: null,
    });
  }
  return { ok: true, data: { nextStage } };
}
