import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const api = "https://api.box.com";
const uploadApi = "https://upload.box.com/api/2.0";
const uploadTokenScope = "base_upload";
const directUploadLimit = 50_000_000;
export const boxUploadLimit = 250_000_000;

export const boxId = z.string().regex(/^\d{1,30}$/);
const tokenResponse = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() });
const scopedTokenResponse = tokenResponse.extend({
  restricted_to: z.array(z.object({ scope: z.string(), object: z.object({ id: boxId, type: z.string() }) })),
});
const fileResponse = z.object({ id: boxId, name: z.string(), size: z.number(), parent: z.object({ id: boxId }), item_status: z.literal("active") });
const chunkSession = z.object({
  part_size: z.number().int().positive(),
  session_endpoints: z.object({ upload_part: z.url(), commit: z.url() }),
});
const assetKind = z.enum(["raw_audio", "final_audio", "cover", "description_logo", "description_band", "description_cover"]);
const uploadReceipt = z.object({
  id: z.uuid(), ownerId: z.string(), episodeId: z.uuid(), folderId: boxId, kind: assetKind,
  fileName: z.string(), uploadName: z.string(), size: z.number().int().positive().max(boxUploadLimit), expiresAt: z.number(),
});

export type BoxUploadReceipt = z.infer<typeof uploadReceipt>;

let tokenCache: { token: string; expiresAt: number } | undefined;
let tokenRequest: Promise<string> | undefined;

function boxCredentials() {
  const clientId = process.env.BOX_CLIENT_ID?.trim();
  const clientSecret = process.env.BOX_CLIENT_SECRET?.trim();
  const enterpriseId = process.env.BOX_ENTERPRISE_ID?.trim();
  return clientId && clientSecret && enterpriseId ? { clientId, clientSecret, enterpriseId } : null;
}

export function isBoxConfigured() {
  return Boolean(boxCredentials());
}

async function exchangeToken(parameters: Record<string, string>) {
  const response = await fetch(`${api}/oauth2/token`, {
    method: "POST",
    body: new URLSearchParams(parameters),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Box recusou a autenticação (${response.status}).`);
  return response.json() as Promise<unknown>;
}

async function getServiceToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  if (tokenRequest) return tokenRequest;
  const credentials = boxCredentials();
  if (!credentials || !boxId.safeParse(credentials.enterpriseId).success) throw new Error("Confira as credenciais do Box na Vercel.");

  tokenRequest = (async () => {
    const token = tokenResponse.parse(await exchangeToken({
      grant_type: "client_credentials",
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      box_subject_type: "enterprise",
      box_subject_id: credentials.enterpriseId,
    }));
    tokenCache = { token: token.access_token, expiresAt: Date.now() + token.expires_in * 1000 };
    return token.access_token;
  })();

  try {
    return await tokenRequest;
  } finally {
    tokenRequest = undefined;
  }
}

async function boxFetch(url: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${await getServiceToken()}`);
  const response = await fetch(url, { ...init, headers, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (response.status === 401) tokenCache = undefined;
  return response;
}

async function getOrCreateFolder(parentId: string, name: string) {
  const response = await boxFetch(`${api}/2.0/folders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, parent: { id: parentId } }),
  });
  if (response.ok) return z.object({ id: boxId }).parse(await response.json()).id;
  if (response.status === 409) {
    const conflict = z.object({ id: boxId, type: z.literal("folder"), name: z.string() });
    const payload = z.object({ context_info: z.object({ conflicts: z.union([conflict, z.array(conflict)]) }) }).safeParse(await response.json());
    if (payload.success) {
      const entry = [payload.data.context_info.conflicts].flat().find((item) => item.name === name);
      if (entry) return entry.id;
    }
  }
  throw new Error(`O Box não conseguiu preparar a pasta (${response.status}).`);
}

function signReceipt(payload: string) {
  const key = boxCredentials()?.clientSecret;
  if (!key) throw new Error("Box não configurado.");
  return createHmac("sha256", key).update(`audia-box-upload:${payload}`).digest();
}

export function readBoxReceipt(receipt: string): BoxUploadReceipt | null {
  const [payload, signature, extra] = receipt.split(".");
  if (!payload || !signature || extra) return null;
  try {
    const expected = signReceipt(payload);
    const received = Buffer.from(signature, "base64url");
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
    const data = uploadReceipt.parse(JSON.parse(Buffer.from(payload, "base64url").toString()));
    return data.expiresAt > Date.now() ? data : null;
  } catch {
    return null;
  }
}

function boxUploadUrl(value: string) {
  const url = new URL(value);
  const allowedHost = url.hostname === "upload.box.com" || /^upload(?:-[a-z0-9-]+)?\.app\.box\.com$/.test(url.hostname);
  if (url.protocol !== "https:" || !allowedHost || url.username || url.password || url.port) throw new Error("Endereço de upload do Box não reconhecido.");
  return url.href;
}

export async function beginBoxUpload(input: Pick<BoxUploadReceipt, "ownerId" | "episodeId" | "kind" | "fileName" | "size">) {
  const root = await getOrCreateFolder("0", "Audia");
  const folderId = await getOrCreateFolder(root, `Episódio ${input.episodeId}`);
  const uploadToken = scopedTokenResponse.parse(await exchangeToken({
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token_type: "urn:ietf:params:oauth:token-type:access_token",
    subject_token: await getServiceToken(),
    scope: uploadTokenScope,
    resource: `${api}/2.0/folders/${folderId}`,
  }));
  if (!uploadToken.restricted_to.length || uploadToken.restricted_to.some(({ scope, object }) => scope !== uploadTokenScope || object.type !== "folder" || object.id !== folderId)) {
    throw new Error("O Box não limitou o acesso à pasta do episódio.");
  }

  const id = crypto.randomUUID();
  const safeName = input.fileName.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(-120);
  const uploadName = `${id}-${safeName}`;
  const receipt = Buffer.from(JSON.stringify({ ...input, id, uploadName, folderId, expiresAt: Date.now() + uploadToken.expires_in * 1000 })).toString("base64url");
  const common = { provider: "box" as const, folderId, uploadName, uploadToken: uploadToken.access_token, receipt: `${receipt}.${signReceipt(receipt).toString("base64url")}` };

  if (input.size <= directUploadLimit) return { ...common, mode: "direct" as const, uploadUrl: `${uploadApi}/files/content` };

  const response = await boxFetch(`${uploadApi}/files/upload_sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder_id: folderId, file_name: uploadName, file_size: input.size }),
  });
  if (!response.ok) throw new Error(`O Box recusou a sessão de upload (${response.status}).`);
  const session = chunkSession.parse(await response.json());
  return { ...common, mode: "chunked" as const, partSize: session.part_size, uploadUrl: boxUploadUrl(session.session_endpoints.upload_part), commitUrl: boxUploadUrl(session.session_endpoints.commit) };
}

export async function verifyBoxUpload(fileId: string, receipt: BoxUploadReceipt) {
  const response = await boxFetch(`${api}/2.0/files/${fileId}?fields=id,name,size,parent,item_status`);
  if (!response.ok) return false;
  const file = fileResponse.safeParse(await response.json());
  return file.success && file.data.id === fileId && file.data.parent.id === receipt.folderId
    && file.data.name === receipt.uploadName && file.data.size === receipt.size;
}

export async function getBoxDownloadUrl(fileId: string) {
  const response = await boxFetch(`${api}/2.0/files/${boxId.parse(fileId)}/content`, { redirect: "manual" });
  const location = response.headers.get("Location");
  if (response.status !== 302 || !location) throw new Error("O Box não disponibilizou o download.");
  const url = new URL(location);
  if (url.protocol !== "https:" || url.username || url.password || !/(^|\.)boxcloud\.com$/.test(url.hostname)) throw new Error("Endereço de download do Box não reconhecido.");
  return url.href;
}
