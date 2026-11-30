import "server-only";

import { and, asc, eq } from "drizzle-orm";
import type { AiEndpoint, AiEndpointKind } from "@/features/integrations/ai-endpoint-types";
import { db } from "@/server/db";
import { aiEndpoints } from "@/server/db/schema";

export const endpointFields = {
  id: aiEndpoints.id,
  kind: aiEndpoints.kind,
  name: aiEndpoints.name,
  model: aiEndpoints.model,
  secretName: aiEndpoints.secretName,
  priority: aiEndpoints.priority,
  active: aiEndpoints.active,
};

export function listAiEndpoints(ownerId: string, kind?: AiEndpointKind): Promise<AiEndpoint[]> {
  return db.select(endpointFields).from(aiEndpoints)
    .where(and(eq(aiEndpoints.ownerId, ownerId), kind ? eq(aiEndpoints.kind, kind) : undefined))
    .orderBy(asc(aiEndpoints.priority), asc(aiEndpoints.createdAt), asc(aiEndpoints.id));
}
