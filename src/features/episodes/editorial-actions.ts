"use server";

import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { EpisodeResearchDraft } from "@/features/editorial-calendar/types";
import { imageLink } from "./cover-settings";
import { episodeTitle, genreFromFactSheet, syncPautaTitle, titleUsesGenre } from "./episode-title";
import { getEditorialSettings } from "@/server/ai/editorial-buffer-store";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { episodeAssets, episodePublications, episodeResearch, episodes, programs } from "@/server/db/schema";
import type { ActionResult } from "@/features/programs/actions";

const editorialField = z.enum(["description", "mentioned", "pauta"]);
export type EditorialField = z.infer<typeof editorialField>;

const columns = {
  description: "descriptionHtml",
  mentioned: "mentionedHtml",
  pauta: "pautaDocument",
} as const;

const saveInput = z.object({
  episodeId: z.uuid(),
  field: editorialField,
  content: z.string().max(100_000),
  previous: z.string().max(100_000),
});

const researchInput = z.object({
  episodeId: z.uuid(),
  searchQuery: z.string().trim().max(500),
  researchNotes: z.string().max(20_000),
  sources: z.string().max(20_000),
  editorialDirection: z.string().max(10_000),
  factSheet: z.string().max(10_000),
  revision: z.number().int().nonnegative().nullable(),
});

export async function saveEpisodeResearch(raw: z.infer<typeof researchInput>): Promise<ActionResult<EpisodeResearchDraft & {
  titlePatch?: { title: string; pauta: string };
}>> {
  const parsed = researchInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Revise o tamanho dos campos de pesquisa." };
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  const { episodeId, revision, ...fields } = parsed.data;

  return db.transaction(async (tx) => {
    const [row] = await tx.select({ episode: episodes, programName: programs.name }).from(episodes)
      .innerJoin(programs, eq(episodes.programId, programs.id))
      .where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId))).limit(1);
    if (!row) return { ok: false, error: "Episódio não encontrado." };
    const [existing] = await tx.select({ updatedAt: episodeResearch.updatedAt }).from(episodeResearch)
      .where(eq(episodeResearch.episodeId, episodeId)).limit(1);
    const latest = existing?.updatedAt.getTime() ?? null;
    if (latest !== revision) return { ok: false, error: "A pesquisa mudou em outra sessão. Recarregue antes de salvar." };
    const updatedAt = new Date(Math.max(Date.now(), (latest ?? 0) + 1));
    const values = { ...fields, updatedAt };
    await tx.insert(episodeResearch).values({ episodeId, ...values })
      .onConflictDoUpdate({ target: episodeResearch.episodeId, set: values });
    const { episode, programName } = row;
    const { titleTemplate } = await getEditorialSettings(episode.programId, tx);
    const result: EpisodeResearchDraft = { ...fields, revision: updatedAt.getTime() };
    if (!titleUsesGenre(titleTemplate)) return { ok: true, data: result };

    const title = episodeTitle(titleTemplate, { ...episode, programName, genre: genreFromFactSheet(fields.factSheet) });
    if (title === episode.title) return { ok: true, data: result };
    const pauta = syncPautaTitle(episode.pautaDocument, episode.title, title);
    await tx.update(episodes).set({ title, pautaDocument: pauta, updatedAt })
      .where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId)));
    return { ok: true, data: { ...result, titlePatch: { title, pauta } } };
  });
}

export async function saveEditorialText(raw: z.infer<typeof saveInput>): Promise<ActionResult<{ content: string }>> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Revise o texto. O limite é de 100 mil caracteres." };
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };

  const { episodeId, field, content, previous } = parsed.data;
  const key = columns[field];
  const [saved] = await db.update(episodes)
    .set({ [key]: content, updatedAt: new Date() })
    .where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId), eq(episodes[key], previous)))
    .returning({ id: episodes.id });
  if (!saved) return { ok: false, error: "O episódio mudou em outra sessão. Recarregue antes de salvar novamente." };
  return { ok: true, data: { content } };
}

const publicationInput = z.object({
  episodeId: z.uuid(),
  platform: z.enum(["spotify", "anchor", "apple", "youtube", "rss"]),
  url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]),
});

export async function saveEpisodePublication(raw: z.infer<typeof publicationInput>): Promise<ActionResult<{ url: string }>> {
  const parsed = publicationInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Informe um link válido, começando com http:// ou https://." };
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };

  const { episodeId, platform, url } = parsed.data;
  return db.transaction(async (tx) => {
    const [episode] = await tx.select({ id: episodes.id }).from(episodes)
      .where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId))).limit(1);
    if (!episode) return { ok: false, error: "Episódio não encontrado." };
    const [existing] = await tx.select().from(episodePublications)
      .where(and(eq(episodePublications.episodeId, episodeId), eq(episodePublications.platform, platform))).limit(1);
    const now = new Date();
    if (existing) {
      await tx.update(episodePublications).set({ url: url || null, publishedAt: url ? existing.publishedAt ?? now : null, updatedAt: now })
        .where(eq(episodePublications.id, existing.id));
    } else if (url) {
      await tx.insert(episodePublications).values({ id: crypto.randomUUID(), episodeId, platform, url, publishedAt: now, createdAt: now, updatedAt: now });
    }
    return { ok: true, data: { url } };
  });
}

const imageInputs = z.object({
  episodeId: z.uuid(),
  links: z.object({
    cover: imageLink,
    description_logo: imageLink,
    description_band: imageLink,
    description_cover: imageLink,
  }).partial(),
});

type ImageLinks = z.infer<typeof imageInputs>["links"];

export async function saveEpisodeImageLinks(raw: z.infer<typeof imageInputs>): Promise<ActionResult<{ id: string; kind: string; url: string }[]>> {
  const parsed = imageInputs.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Informe um link direto para a imagem, começando com http:// ou https://." };
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  const { episodeId, links } = parsed.data;
  return db.transaction(async (tx) => {
    const [episode] = await tx.select({ id: episodes.id }).from(episodes)
      .where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId))).limit(1);
    if (!episode) return { ok: false, error: "Episódio não encontrado." };
    const external = and(eq(episodeAssets.episodeId, episodeId), isNull(episodeAssets.storageKey));
    const existing = await tx.select({ id: episodeAssets.id, kind: episodeAssets.kind }).from(episodeAssets).where(external);
    const now = new Date();
    const saved = [];
    for (const [kind, url] of Object.entries(links) as [keyof ImageLinks, string][]) {
      const prior = existing.find((asset) => asset.kind === kind);
      if (!url) {
        if (prior) await tx.delete(episodeAssets).where(and(external, eq(episodeAssets.kind, kind)));
        continue;
      }
      const id = prior?.id ?? crypto.randomUUID();
      if (prior) await tx.update(episodeAssets).set({ url, updatedAt: now }).where(eq(episodeAssets.id, id));
      else await tx.insert(episodeAssets).values({ id, episodeId, kind, url, createdAt: now, updatedAt: now });
      saved.push({ id, kind, url });
    }
    return { ok: true, data: saved };
  });
}
