"use server";

import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { endpointFields, endpointOrder } from "@/server/ai/endpoints";
import { requestOpenRouter } from "@/server/ai/openrouter";
import { db } from "@/server/db";
import { aiEndpoints } from "@/server/db/schema";
import { normalizeOpenRouterEndpoint, type AiEndpoint } from "./ai-endpoint-types";

const endpointInput = z.object({
  id: z.uuid().optional(),
  kind: z.enum(["research", "execution"]),
  model: z.string().trim().regex(/^[a-z0-9][a-z0-9._:/-]{0,199}$/i),
  endpointUrl: z.string().trim().max(200),
  active: z.boolean(),
});

export async function saveAiEndpoint(raw: Omit<AiEndpoint, "id" | "priority"> & { id?: string; endpointUrl: string }) {
  const parsed = endpointInput.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: "Confira o ID do modelo e a URL do endpoint." };
  if (!normalizeOpenRouterEndpoint(parsed.data.endpointUrl)) {
    return { ok: false as const, error: "Informe a URL oficial de Chat Completions do OpenRouter." };
  }
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false as const, error: "Sua sessão expirou. Entre novamente." };

  const { id, kind, model, active } = parsed.data;
  const queue = and(eq(aiEndpoints.ownerId, ownerId), eq(aiEndpoints.kind, kind));
  const now = new Date();
  const [endpoint] = id
    ? await db.update(aiEndpoints).set({ model, active, updatedAt: now })
      .where(and(queue, eq(aiEndpoints.id, id))).returning(endpointFields)
    : await db.transaction(async (tx) => {
      const [last] = await tx.select({ priority: aiEndpoints.priority }).from(aiEndpoints)
        .where(queue).orderBy(desc(aiEndpoints.priority)).limit(1);
      return tx.insert(aiEndpoints).values({
        id: crypto.randomUUID(), ownerId, kind, name: model, model, active,
        priority: (last?.priority ?? 0) + 1, createdAt: now, updatedAt: now,
      }).returning(endpointFields);
    });
  if (!endpoint) return { ok: false as const, error: "Endpoint indisponível." };
  return { ok: true as const, endpoint };
}

export async function moveAiEndpoint(id: string, direction: -1 | 1) {
  const ownerId = await getCurrentUserId();
  const unavailable = { ok: false as const, error: "Endpoint indisponível." };
  if (!ownerId || !z.uuid().safeParse(id).success || (direction !== -1 && direction !== 1)) return unavailable;

  return db.transaction(async (tx) => {
    const [endpoint] = await tx.select({ kind: aiEndpoints.kind }).from(aiEndpoints)
      .where(and(eq(aiEndpoints.id, id), eq(aiEndpoints.ownerId, ownerId))).limit(1);
    if (!endpoint) return unavailable;

    const queue = and(eq(aiEndpoints.ownerId, ownerId), eq(aiEndpoints.kind, endpoint.kind));
    const ordered = await tx.select({ id: aiEndpoints.id, priority: aiEndpoints.priority }).from(aiEndpoints)
      .where(queue).orderBy(...endpointOrder);
    const index = ordered.findIndex((item) => item.id === id);
    const next = index + direction;
    if (next < 0 || next >= ordered.length) return { ok: true as const, order: ordered };

    [ordered[index], ordered[next]] = [ordered[next], ordered[index]];
    for (const [position, item] of ordered.entries()) {
      const priority = position + 1;
      if (item.priority === priority) continue;
      await tx.update(aiEndpoints).set({ priority, updatedAt: new Date() })
        .where(and(queue, eq(aiEndpoints.id, item.id)));
      item.priority = priority;
    }
    return { ok: true as const, order: ordered };
  });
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
    await requestOpenRouter(endpoint.model, "Responda somente com a palavra OK.", "test", 18_000);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Não foi possível testar o endpoint." };
  }
}
