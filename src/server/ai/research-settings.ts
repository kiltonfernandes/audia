import "server-only";

import { eq } from "drizzle-orm";
import { defaultResearchSettings, researchSettingsSchema, type ResearchSettings } from "@/features/episodes/research-settings";
import { db } from "@/server/db";
import { snakepitAppSettings } from "@/server/db/snakepit-schema";

function settingsId(ownerId: string) {
  return `audia-research:${ownerId}`;
}

export async function getResearchSettings(ownerId: string): Promise<ResearchSettings> {
  const [row] = await db.select({ prompts: snakepitAppSettings.prompts }).from(snakepitAppSettings)
    .where(eq(snakepitAppSettings.id, settingsId(ownerId)));
  const prompts = row?.prompts as { episodeResearch?: unknown } | undefined;
  const parsed = researchSettingsSchema.safeParse(prompts?.episodeResearch);
  return parsed.success ? parsed.data : defaultResearchSettings;
}

export async function storeResearchSettings(ownerId: string, settings: ResearchSettings) {
  const values = { prompts: { episodeResearch: settings }, updatedAt: new Date() };
  await db.insert(snakepitAppSettings).values({ id: settingsId(ownerId), ...values })
    .onConflictDoUpdate({ target: snakepitAppSettings.id, set: values });
}
