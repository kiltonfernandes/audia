import "server-only";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { defaultResearchSettings, researchSettingsSchema, type ResearchSettings } from "@/features/episodes/research-settings";
import { db } from "@/server/db";
import { snakepitAppSettings } from "@/server/db/snakepit-schema";

type PromptKind = "research" | "description";

export const descriptionPromptSchema = z.string().trim().min(1).max(8_000);
const defaultDescriptionPrompt = "Escreva a descrição pública do episódio em Markdown. Inclua uma abertura curta e uma seção de tópicos com o título 'Neste episódio'.";

async function readPrompts(ownerId: string, kind: PromptKind) {
  const [row] = await db.select({ prompts: snakepitAppSettings.prompts }).from(snakepitAppSettings)
    .where(eq(snakepitAppSettings.id, `audia-${kind}:${ownerId}`));
  return row?.prompts;
}

async function storePrompts(ownerId: string, kind: PromptKind, prompts: object) {
  const values = { prompts, updatedAt: new Date() };
  await db.insert(snakepitAppSettings).values({ id: `audia-${kind}:${ownerId}`, ...values })
    .onConflictDoUpdate({ target: snakepitAppSettings.id, set: values });
}

export async function getResearchSettings(ownerId: string): Promise<ResearchSettings> {
  const prompts = await readPrompts(ownerId, "research") as { episodeResearch?: unknown } | undefined;
  const parsed = researchSettingsSchema.safeParse(prompts?.episodeResearch);
  return parsed.success ? parsed.data : defaultResearchSettings;
}

export async function storeResearchSettings(ownerId: string, settings: ResearchSettings) {
  await storePrompts(ownerId, "research", { episodeResearch: settings });
}

export async function getDescriptionPrompt(ownerId: string) {
  const prompts = await readPrompts(ownerId, "description") as { episodeDescription?: unknown } | undefined;
  const parsed = descriptionPromptSchema.safeParse(prompts?.episodeDescription);
  return parsed.success ? parsed.data : defaultDescriptionPrompt;
}

export async function storeDescriptionPrompt(ownerId: string, prompt: string) {
  await storePrompts(ownerId, "description", { episodeDescription: prompt });
}
