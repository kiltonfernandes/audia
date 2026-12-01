import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { draftEditorialText, generateEpisodePauta, generateEpisodeResearch } from "@/features/episodes/ai-actions";
import { researchFields } from "@/features/episodes/research-settings";
import type { OpenRouterEvent, OpenRouterOperation, OpenRouterProgress, OpenRouterResult } from "@/features/integrations/openrouter-progress-types";
import { requestOpenRouter } from "@/server/ai/openrouter";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { aiEndpoints } from "@/server/db/schema";

export const maxDuration = 120;

const operationInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("research"),
    episodeId: z.uuid(),
    inputs: z.object(Object.fromEntries(researchFields.map(([key, , limit]) => [key, z.string().trim().max(limit).optional()]))),
  }),
  z.object({ kind: z.enum(["pauta", "description", "mentioned"]), episodeId: z.uuid() }),
  z.object({ kind: z.literal("test"), endpointId: z.uuid() }),
]);

async function runOperation(ownerId: string, operation: OpenRouterOperation, progress: OpenRouterProgress): Promise<OpenRouterResult> {
  switch (operation.kind) {
    case "research":
      return generateEpisodeResearch(ownerId, operation, progress);
    case "pauta":
      return generateEpisodePauta(ownerId, operation.episodeId, progress);
    case "description":
    case "mentioned":
      return draftEditorialText(ownerId, operation.episodeId, operation.kind, progress);
    case "test": {
      const [endpoint] = await db.select({ model: aiEndpoints.model }).from(aiEndpoints)
        .where(and(eq(aiEndpoints.id, operation.endpointId), eq(aiEndpoints.ownerId, ownerId))).limit(1);
      if (!endpoint) return { ok: false, error: "Endpoint indisponível." };
      try {
        await requestOpenRouter({
          model: endpoint.model, prompt: "Responda somente com a palavra OK.", mode: "test", timeout: 18_000,
        }, progress);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : "Não foi possível testar o endpoint." };
      }
    }
  }
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") {
    return Response.json({ ok: false, error: "Origem da chamada inválida." }, { status: 403 });
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return Response.json({ ok: false, error: "Formato da chamada inválido." }, { status: 415 });
  }
  const ownerId = await getCurrentUserId();
  if (!ownerId) return Response.json({ ok: false, error: "Sua sessão expirou. Entre novamente." }, { status: 401 });

  const parsed = operationInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Confira os dados da chamada." }, { status: 400 });

  const stopped = new AbortController();
  const signal = AbortSignal.any([request.signal, stopped.signal]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      function send(event: OpenRouterEvent) {
        if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }

      void runOperation(ownerId, parsed.data, { signal, report: (update) => send({ type: "progress", update }) })
        .catch((): OpenRouterResult => ({ ok: false, error: "O Audia não conseguiu concluir a chamada. Tente novamente." }))
        .then((result) => {
          send({ type: "result", result });
          if (!stopped.signal.aborted) controller.close();
        });
    },
    cancel() {
      stopped.abort();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
