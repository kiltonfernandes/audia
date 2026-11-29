"use server";

import { and, asc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { episodes, programBlocks, programs } from "@/server/db/schema";
import { completeWithOpenRouter } from "@/server/ai/openrouter";
import type { ActionResult } from "@/features/programs/actions";

export async function generateEpisodePauta(episodeId: string): Promise<ActionResult<{ pauta: string }>> {
  if (!z.string().uuid().safeParse(episodeId).success) return { ok: false, error: "Episódio inválido." };
  if (!auth) return { ok: false, error: "Configure o banco e a autenticação primeiro." };
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Entre novamente para continuar." };

  const [episode] = await db.select().from(episodes)
    .where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, session.user.id))).limit(1);
  if (!episode) return { ok: false, error: "Episódio não encontrado." };
  const [program] = await db.select().from(programs)
    .where(and(eq(programs.id, episode.programId), eq(programs.ownerId, session.user.id))).limit(1);
  if (!program) return { ok: false, error: "Programa não encontrado." };
  const blocks = await db.select().from(programBlocks).where(eq(programBlocks.programId, program.id)).orderBy(asc(programBlocks.position));
  const topic = episode.topicType === "news" ? `Assunto: ${episode.news}\nLink opcional: ${episode.newsUrl ?? "não informado"}` : `Banda: ${episode.band}\nÁlbum: ${episode.album}`;
  const prompt = [
    `Crie uma pauta editorial para o episódio ${episode.title}.`,
    topic,
    `Segway de abertura do programa: ${program.intro || "não configurado"}`,
    `Segway de encerramento do programa: ${program.outro || "não configurado"}`,
    "Blocos e prompts do programa:",
    ...blocks.map((block, index) => `${index + 1}. ${block.title}: ${block.prompt}`),
    "Organize a pauta em Markdown. Preserve os segways literalmente. Para notícias, não invente fatos nem afirme que verificou o link.",
  ].join("\n\n");
  try {
    const pauta = await completeWithOpenRouter(prompt);
    await db.update(episodes).set({ pautaDocument: pauta, updatedAt: new Date() }).where(eq(episodes.id, episode.id));
    return { ok: true, data: { pauta } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "A geração editorial falhou." };
  }
}
