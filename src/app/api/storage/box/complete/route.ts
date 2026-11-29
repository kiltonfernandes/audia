import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { episodeAssets, episodes } from "@/server/db/schema";
import { boxId, readBoxReceipt, verifyBoxUpload } from "@/server/storage/box";

export const runtime = "nodejs";

const input = z.object({ receipt: z.string().min(1).max(4000), fileId: boxId });

export async function POST(request: Request) {
  const ownerId = await getCurrentUserId();
  if (!ownerId) return Response.json({ error: "Não autenticado." }, { status: 401 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Arquivo inválido." }, { status: 400 });

  const receipt = readBoxReceipt(parsed.data.receipt);
  if (!receipt || receipt.ownerId !== ownerId) {
    return Response.json({ error: "A autorização de envio venceu. Selecione o arquivo novamente." }, { status: 403 });
  }
  const [episode] = await db.select({ id: episodes.id }).from(episodes)
    .where(and(eq(episodes.id, receipt.episodeId), eq(episodes.ownerId, ownerId))).limit(1);
  if (!episode) return Response.json({ error: "Episódio não encontrado." }, { status: 404 });

  try {
    const fileId = parsed.data.fileId;
    if (!await verifyBoxUpload(fileId, receipt)) {
      return Response.json({ error: "O Box ainda não confirmou o arquivo enviado." }, { status: 409 });
    }
    const now = new Date();
    await db.insert(episodeAssets).values({
      id: receipt.id, episodeId: episode.id, kind: receipt.kind, altText: receipt.fileName,
      storageKey: `box:${fileId}`, url: `box://files/${fileId}`, createdAt: now, updatedAt: now,
    }).onConflictDoNothing({ target: episodeAssets.id });
    return Response.json({ id: receipt.id, kind: receipt.kind, fileName: receipt.fileName });
  } catch {
    return Response.json({ error: "Não foi possível associar o arquivo do Box ao episódio." }, { status: 502 });
  }
}
