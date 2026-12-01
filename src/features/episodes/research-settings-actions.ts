"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUserId } from "@/server/auth/session";
import { storeResearchSettings } from "@/server/ai/research-settings";
import { researchSettingsSchema, type ResearchSettings } from "./research-settings";

export async function saveResearchSettings(raw: ResearchSettings) {
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false as const, error: "Sua sessão expirou. Entre novamente." };
  const parsed = researchSettingsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: "Preencha o prompt de pesquisa e confira os campos selecionados." };
  await storeResearchSettings(ownerId, parsed.data);
  revalidatePath("/");
  revalidatePath("/settings/prompts");
  return { ok: true as const, settings: parsed.data };
}
