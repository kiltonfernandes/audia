"use server";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { mcpApiKeys } from "@/server/db/schema";

export async function listMcpKeys() {
  const ownerId = await getCurrentUserId();
  if (!ownerId) return [];
  return db.select({ id: mcpApiKeys.id, name: mcpApiKeys.name, tokenPrefix: mcpApiKeys.tokenPrefix, createdAt: mcpApiKeys.createdAt, lastUsedAt: mcpApiKeys.lastUsedAt })
    .from(mcpApiKeys)
    .where(and(eq(mcpApiKeys.ownerId, ownerId), isNull(mcpApiKeys.revokedAt)))
    .orderBy(desc(mcpApiKeys.createdAt));
}

export async function createMcpKey(name: string) {
  const parsed = z.string().trim().min(1).max(80).safeParse(name);
  if (!parsed.success) return { ok: false as const, error: "Dê um nome para esta conexão." };
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false as const, error: "Entre novamente para criar uma chave." };
  const secret = `audia_mcp_${randomBytes(32).toString("base64url")}`;
  const tokenHash = createHash("sha256").update(secret).digest("hex");
  await db.insert(mcpApiKeys).values({
    id: randomUUID(),
    ownerId,
    name: parsed.data,
    tokenHash,
    tokenPrefix: secret.slice(0, 16),
    createdAt: new Date(),
    lastUsedAt: null,
    revokedAt: null,
  });
  revalidatePath("/settings/integrations");
  return { ok: true as const, secret };
}

export async function revokeMcpKey(id: string) {
  const ownerId = await getCurrentUserId();
  if (!ownerId || !z.uuid().safeParse(id).success) return { ok: false as const, error: "Chave inválida." };
  await db.update(mcpApiKeys).set({ revokedAt: new Date() })
    .where(and(eq(mcpApiKeys.id, id), eq(mcpApiKeys.ownerId, ownerId), isNull(mcpApiKeys.revokedAt)));
  revalidatePath("/settings/integrations");
  return { ok: true as const };
}
