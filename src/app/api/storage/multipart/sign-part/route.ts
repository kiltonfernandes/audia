import { UploadPartCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { episodes } from "@/server/db/schema";
import { getR2Client, getR2Configuration } from "@/server/storage/r2";

export const runtime = "nodejs";
const inputSchema = z.object({ episodeId: z.uuid(), key: z.string().min(1).max(1024), uploadId: z.string().min(1).max(2048), partNumber: z.number().int().min(1).max(10_000) });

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
  const command = new UploadPartCommand({ Bucket: bucket, Key: parsed.data.key, UploadId: parsed.data.uploadId, PartNumber: parsed.data.partNumber });
  const url = await getSignedUrl(getR2Client(), command, { expiresIn: 900 });
  return NextResponse.json({ url });
}
