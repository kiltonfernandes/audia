"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { endpointFields } from "@/server/ai/endpoints";
import { requestOpenRouter } from "@/server/ai/openrouter";
import { db } from "@/server/db";
import { aiEndpoints } from "@/server/db/schema";
import { openRouterSecretPattern, type AiEndpoint } from "./ai-endpoint-types";

const endpointInput = z.object({
  id: z.uuid().optional(),
  kind: z.enum(["research", "execution"]),
  name: z.string().trim().min(1).max(100),
  model: z.string().trim().regex(/^[a-z0-9][a-z0-9._:/-]{0,199}$/i),
  secretName: z.string().trim().max(100).regex(openRouterSecretPattern),
  priority: z.number().int().min(0).max(9999),
  active: z.boolean(),
});

export async function saveAiEndpoint(raw: Omit<AiEndpoint, "id"> & { id?: string }) {
  const parsed = endpointInput.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: "Confira o nome, o ID do modelo, o secret do OpenRouter e a prioridade." };
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false as const, error: "Sua sessão expirou. Entre novamente." };

  const { id, kind, ...fields } = parsed.data;
  const now = new Date();
  const [endpoint] = id
    ? await db.update(aiEndpoints).set({ ...fields, updatedAt: now })
      .where(and(eq(aiEndpoints.id, id), eq(aiEndpoints.ownerId, ownerId), eq(aiEndpoints.kind, kind))).returning(endpointFields)
    : await db.insert(aiEndpoints).values({ id: crypto.randomUUID(), ownerId, kind, ...fields, createdAt: now, updatedAt: now }).returning(endpointFields);
  if (!endpoint) return { ok: false as const, error: "Endpoint indisponível." };
  return { ok: true as const, endpoint };
}

export async function removeAiEndpoint(id: string) {
  const ownerId = await getCurrentUserId();
  if (!ownerId || !z.uuid().safeParse(id).success) return { ok: false as const, error: "Endpoint indisponível." };
  const [removed] = await db.delete(aiEndpoints)
    .where(and(eq(aiEndpoints.id, id), eq(aiEndpoints.ownerId, ownerId))).returning({ id: aiEndpoints.id });
  if (!removed) return { ok: false as const, error: "Endpoint indisponível." };
  return { ok: true as const };
}

export async function testAiEndpoint(id: string) {
  const ownerId = await getCurrentUserId();
  if (!ownerId || !z.uuid().safeParse(id).success) return { ok: false as const, error: "Endpoint indisponível." };
  const [endpoint] = await db.select(endpointFields).from(aiEndpoints)
    .where(and(eq(aiEndpoints.id, id), eq(aiEndpoints.ownerId, ownerId))).limit(1);
  if (!endpoint) return { ok: false as const, error: "Endpoint indisponível." };
  try {
    await requestOpenRouter(endpoint, "Responda somente com a palavra OK.", "test", 18_000);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Não foi possível testar o endpoint." };
  }
}
