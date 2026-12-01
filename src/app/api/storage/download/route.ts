import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { db } from "@/server/db";
import { episodeAssets, episodes } from "@/server/db/schema";
import { createEpisodeAssetDownloadUrl } from "@/server/storage/episode-assets";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const ownerId = await getCurrentUserId();
  if (!ownerId) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const query = new URL(request.url).searchParams;
  const id = query.get("assetId");
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  const [asset] = await db.select({ key: episodeAssets.storageKey, fileName: episodeAssets.altText }).from(episodeAssets)
    .innerJoin(episodes, eq(episodes.id, episodeAssets.episodeId))
    .where(and(eq(episodeAssets.id, id!), eq(episodes.ownerId, ownerId))).limit(1);
  if (!asset?.key) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  try {
    const url = await createEpisodeAssetDownloadUrl(asset.key, query.get("download") === "1" ? asset.fileName : undefined);
    const headers = { "Cache-Control": "no-store" };
    if (query.get("redirect") === "1") return NextResponse.redirect(url, { status: 302, headers });
    return NextResponse.json({ url }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível abrir o arquivo no armazenamento." }, { status: 502 });
  }
}
