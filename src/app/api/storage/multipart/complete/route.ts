import { CompleteMultipartUploadCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { episodeAssets, episodes } from "@/server/db/schema";
import { getR2Client, getR2Configuration } from "@/server/storage/r2";

export const runtime = "nodejs";
const inputSchema = z.object({
  episodeId: z.uuid(), key: z.string().min(1).max(1024), uploadId: z.string().min(1).max(2048),
  kind: z.enum(["cover", "description_logo", "description_band", "description_cover", "raw_audio", "final_audio"]),
  fileName: z.string().trim().min(1).max(240),
  parts: z.array(z.object({ ETag: z.string().min(1).max(256), PartNumber: z.number().int().min(1).max(10_000) })).min(1).max(10_000),
});

export async function POST(request: Request) {
  const ownerId = await getCurrentUserId();
  if (!ownerId) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !parsed.data.key.startsWith(`users/${ownerId}/episodes/${parsed.data.episodeId}/`)) {
    return NextResponse.json({ error: "Envio inválido." }, { status: 400 });
  }
  const [episode] = await db.select({ id: episodes.id }).from(episodes)
    .where(and(eq(episodes.id, parsed.data.episodeId), eq(episodes.ownerId, ownerId))).limit(1);
  if (!episode) return NextResponse.json({ error: "Episódio não encontrado." }, { status: 404 });
  const { bucket } = getR2Configuration();
  await getR2Client().send(new CompleteMultipartUploadCommand({
    Bucket: bucket, Key: parsed.data.key, UploadId: parsed.data.uploadId,
    MultipartUpload: { Parts: [...parsed.data.parts].sort((a, b) => a.PartNumber - b.PartNumber) },
  }));
  const assetId = crypto.randomUUID();
  const now = new Date();
  await db.insert(episodeAssets).values({
    id: assetId, episodeId: parsed.data.episodeId, kind: parsed.data.kind,
    url: `r2://${bucket}/${parsed.data.key}`, storageKey: parsed.data.key,
    altText: parsed.data.fileName, position: 0, createdAt: now, updatedAt: now,
  });
  return NextResponse.json({ id: assetId, kind: parsed.data.kind, fileName: parsed.data.fileName });
}
