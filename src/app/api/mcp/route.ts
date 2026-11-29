import { createHash } from "node:crypto";
import { and, asc, eq, gte, isNull, like, lte, or } from "drizzle-orm";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { db } from "@/server/db";
import { episodeAssets, episodes, mcpApiKeys, programs } from "@/server/db/schema";
import { createEpisodeAssetDownloadUrl } from "@/server/storage/episode-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authenticate(request: Request) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!bearer?.startsWith("audia_mcp_")) return null;
  const tokenHash = createHash("sha256").update(bearer).digest("hex");
  const [key] = await db.select({ id: mcpApiKeys.id, ownerId: mcpApiKeys.ownerId })
    .from(mcpApiKeys).where(and(eq(mcpApiKeys.tokenHash, tokenHash), isNull(mcpApiKeys.revokedAt))).limit(1);
  if (!key) return null;
  await db.update(mcpApiKeys).set({ lastUsedAt: new Date() }).where(eq(mcpApiKeys.id, key.id));
  const origin = request.headers.get("origin");
  const appOrigin = process.env.APP_URL ?? process.env.BETTER_AUTH_URL;
  if (origin && appOrigin && new URL(origin).origin !== new URL(appOrigin).origin) return null;
  return key.ownerId;
}

async function handle(request: Request) {
  const ownerId = await authenticate(request);
  if (!ownerId) return Response.json({ error: "MCP key missing or invalid." }, { status: 401 });

  const server = new McpServer({ name: "audia", version: "0.2.0" });
  server.registerTool("list_podcasts", {
    title: "List podcasts",
    description: "List the podcasts/programs owned by this Audia account.",
    inputSchema: {},
  }, async () => {
    const rows = await db.select({ id: programs.id, name: programs.name, startDate: programs.startDate, weekdays: programs.weekdays })
      .from(programs).where(eq(programs.ownerId, ownerId)).orderBy(asc(programs.name));
    return { content: [{ type: "text", text: JSON.stringify(rows) }] };
  });

  server.registerTool("search_episodes", {
    title: "Search episodes",
    description: "Search this account's episodes by title/topic, optional production stage, and date range.",
    inputSchema: {
      query: z.string().trim().max(160).optional(),
      stage: z.enum(["pauta", "recording", "editing", "publication", "done"]).optional(),
      from: z.iso.date().optional(),
      to: z.iso.date().optional(),
    },
  }, async ({ query, stage, from, to }) => {
    const filters = [eq(episodes.ownerId, ownerId)];
    if (stage) filters.push(eq(episodes.currentStage, stage));
    if (from) filters.push(gte(episodes.productionDate, from));
    if (to) filters.push(lte(episodes.productionDate, to));
    if (query) {
      const pattern = `%${query}%`;
      const topicMatch = or(like(episodes.title, pattern), like(episodes.news, pattern), like(episodes.band, pattern), like(episodes.album, pattern));
      if (topicMatch) filters.push(topicMatch);
    }
    const rows = await db.select({ id: episodes.id, title: episodes.title, productionDate: episodes.productionDate, stage: episodes.currentStage, topicType: episodes.topicType, programId: episodes.programId })
      .from(episodes).where(and(...filters)).orderBy(asc(episodes.productionDate)).limit(50);
    return { content: [{ type: "text", text: JSON.stringify(rows) }] };
  });

  server.registerTool("get_episode_files", {
    title: "Get episode files",
    description: "List the audio and image files attached to one of this account's episodes and return short-lived download links.",
    inputSchema: { episodeId: z.uuid() },
  }, async ({ episodeId }) => {
    const [ownedEpisode] = await db.select({ id: episodes.id }).from(episodes)
      .where(and(eq(episodes.id, episodeId), eq(episodes.ownerId, ownerId))).limit(1);
    if (!ownedEpisode) return { isError: true, content: [{ type: "text", text: "Episode not found." }] };
    const rows = await db.select({ id: episodeAssets.id, kind: episodeAssets.kind, name: episodeAssets.altText, key: episodeAssets.storageKey })
      .from(episodeAssets).where(eq(episodeAssets.episodeId, episodeId));
    const files = await Promise.all(rows.map(async (row) => ({
      id: row.id,
      kind: row.kind,
      name: row.name,
      downloadUrl: row.key ? await createEpisodeAssetDownloadUrl(row.key) : null,
      urlExpiresInSeconds: row.key && !row.key.startsWith("box:") ? 300 : null,
    })));
    return { content: [{ type: "text", text: JSON.stringify(files) }] };
  });

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const response = await transport.handleRequest(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
