import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { episodeAssets, episodes } from "@/server/db/schema";
import { createEpisodeAssetDownloadUrl } from "@/server/storage/r2";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const ownerId = await getCurrentUserId();
  if (!ownerId) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("assetId");
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  const [asset] = await db.select({ key: episodeAssets.storageKey }).from(episodeAssets)
    .innerJoin(episodes, eq(episodes.id, episodeAssets.episodeId))
    .where(and(eq(episodeAssets.id, id!), eq(episodes.ownerId, ownerId))).limit(1);
  if (!asset?.key) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  const url = await createEpisodeAssetDownloadUrl(asset.key);
  return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
}
