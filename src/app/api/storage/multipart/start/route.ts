import { CreateMultipartUploadCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { episodes } from "@/server/db/schema";
import { beginBoxUpload, boxUploadLimit, isBoxConfigured } from "@/server/storage/box";
import { getR2Client, getR2Configuration, isR2Configured } from "@/server/storage/r2";

export const runtime = "nodejs";

const inputSchema = z.object({
  episodeId: z.uuid(),
  fileName: z.string().trim().min(1).max(240),
  contentType: z.string().trim().min(1).max(120),
  fileSize: z.number().int().positive().max(5 * 1024 ** 4),
  kind: z.enum(["cover", "description_logo", "description_band", "description_cover", "raw_audio", "final_audio"]),
});

export async function POST(request: Request) {
  const ownerId = await getCurrentUserId();
  if (!ownerId) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados do arquivo inválidos." }, { status: 400 });
  const input = parsed.data;
  const isAudio = input.kind === "raw_audio" || input.kind === "final_audio";
  if (isAudio ? !input.contentType.startsWith("audio/") : !/^image\/(png|jpeg|webp|avif)$/.test(input.contentType)) {
    return NextResponse.json({ error: "O tipo do arquivo não corresponde ao destino selecionado." }, { status: 415 });
  }
  const [episode] = await db.select({ id: episodes.id }).from(episodes)
    .where(and(eq(episodes.id, input.episodeId), eq(episodes.ownerId, ownerId))).limit(1);
  if (!episode) return NextResponse.json({ error: "Episódio não encontrado." }, { status: 404 });

  if (isBoxConfigured() && (isAudio || !isR2Configured())) {
    if (input.fileSize > boxUploadLimit) return NextResponse.json({ error: "O envio ao Box aceita arquivos de até 250 MB." }, { status: 413 });
    try {
      const upload = await beginBoxUpload({ ownerId, episodeId: input.episodeId, kind: input.kind, fileName: input.fileName, size: input.fileSize });
      return NextResponse.json(upload, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      if (error instanceof Error) console.error("Box upload initialization failed", error.message);
      return NextResponse.json({ error: "Não foi possível iniciar o envio ao Box. Confira as credenciais e permissões da integração." }, { status: 502 });
    }
  }

  if (!isR2Configured()) return NextResponse.json({ error: "Configure o armazenamento no Box ou no R2 para salvar o arquivo." }, { status: 503 });
  const { bucket } = getR2Configuration();
  const fileName = input.fileName.replace(/[\\/]/g, "_").replace(/[^\p{L}\p{N}._ -]/gu, "_");
  const key = `users/${ownerId}/episodes/${input.episodeId}/${crypto.randomUUID()}-${fileName}`;
  const created = await getR2Client().send(new CreateMultipartUploadCommand({
    Bucket: bucket,
    Key: key,
    ContentType: input.contentType,
    Metadata: { "audia-owner": ownerId, "audia-episode": input.episodeId, "audia-kind": input.kind },
  }));
  if (!created.UploadId) return NextResponse.json({ error: "Não foi possível iniciar o envio ao R2." }, { status: 502 });
  const partSize = Math.max(16 * 1024 * 1024, Math.ceil(input.fileSize / 10_000));
  return NextResponse.json({ provider: "r2", key, uploadId: created.UploadId, partSize, partCount: Math.ceil(input.fileSize / partSize) });
}
