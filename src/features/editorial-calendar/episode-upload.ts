import { sha1 } from "@noble/hashes/legacy.js";

type R2Upload = { provider?: "r2"; key: string; uploadId: string; partSize: number; partCount: number };
type BoxUpload = {
  provider: "box";
  folderId: string;
  uploadName: string;
  uploadToken: string;
  receipt: string;
  uploadUrl: string;
} & ({ mode: "direct" } | { mode: "chunked"; partSize: number; commitUrl: string });
type SavedAsset = { id: string; kind: string; fileName: string };
type Progress = (value: string) => void;
type BoxPart = { part_id: string; offset: number; size: number; sha1: string };

async function postJson<T>(path: string, body: object): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "O Audia não conseguiu concluir o envio.");
  return data as T;
}

async function sendToBox(target: BoxUpload, file: File, onProgress: Progress) {
  const authorization = `Bearer ${target.uploadToken}`;
  if (target.mode === "direct") {
    const body = new FormData();
    body.append("attributes", JSON.stringify({ name: target.uploadName, parent: { id: target.folderId } }));
    body.append("file", file, target.uploadName);
    onProgress("Enviando arquivo ao Box…");
    const response = await fetch(target.uploadUrl, { method: "POST", headers: { Authorization: authorization }, body });
    return readBoxFileId(response);
  }

  const parts: BoxPart[] = [];
  const checksum = sha1.create();
  for (let offset = 0; offset < file.size; offset += target.partSize) {
    const end = Math.min(offset + target.partSize, file.size);
    const bytes = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    checksum.update(bytes);
    const response = await fetch(target.uploadUrl, {
      method: "PUT",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/octet-stream",
        "Content-Range": `bytes ${offset}-${end - 1}/${file.size}`,
        Digest: `sha=${toBase64(sha1(bytes))}`,
      },
      body: bytes,
    });
    if (!response.ok) throw boxUploadError(response.status);
    const { part } = await response.json() as { part: BoxPart };
    parts.push(part);
    onProgress(`Enviando ao Box… ${Math.round((end / file.size) * 100)}%`);
  }

  onProgress("Finalizando no Box…");
  const digest = `sha=${toBase64(checksum.digest())}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await fetch(target.commitUrl, {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/json", Digest: digest },
      body: JSON.stringify({ parts }),
    });
    if (response.status !== 202) return readBoxFileId(response);
    const retryAfter = Number(response.headers.get("Retry-After"));
    await new Promise((resolve) => setTimeout(resolve, Math.min(15, Math.max(1, retryAfter || 2)) * 1000));
  }
  throw new Error("O Box demorou para finalizar o arquivo. Tente novamente em instantes.");
}

function toBase64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes));
}

function boxUploadError(status: number) {
  if (status === 413) return new Error("O arquivo ultrapassa o limite da conta do Box.");
  if (status === 401 || status === 403) return new Error("O Box recusou o upload. Confira as permissões do app no Box.");
  return new Error(`O Box não aceitou o envio (${status}).`);
}

async function readBoxFileId(response: Response) {
  if (!response.ok) throw boxUploadError(response.status);
  const data = await response.json() as { entries?: { id: string }[] };
  const id = data.entries?.[0]?.id;
  if (!id || !/^\d{1,30}$/.test(id)) throw new Error("O Box não retornou a identificação do arquivo.");
  return id;
}

export async function uploadEpisodeAsset(episodeId: string, file: File, kind: string, onProgress: Progress) {
  const fields = { episodeId, fileName: file.name, kind };
  const target = await postJson<R2Upload | BoxUpload>("/api/storage/multipart/start", {
    ...fields,
    contentType: file.type || (kind.includes("audio") ? "audio/mpeg" : "image/jpeg"),
    fileSize: file.size,
  });
  if (target.provider === "box") {
    const fileId = await sendToBox(target, file, onProgress);
    return postJson<SavedAsset>("/api/storage/box/complete", { receipt: target.receipt, fileId });
  }

  const { key, uploadId, partSize, partCount } = target;
  const parts: { PartNumber: number; ETag: string }[] = [];
  for (let batch = 1; batch <= partCount; batch += 3) {
    const numbers = Array.from({ length: Math.min(3, partCount - batch + 1) }, (_, index) => batch + index);
    const uploaded = await Promise.all(numbers.map(async (partNumber) => {
      const { url } = await postJson<{ url: string }>("/api/storage/multipart/sign-part", { episodeId, key, uploadId, partNumber });
      const from = (partNumber - 1) * partSize;
      const result = await fetch(url, { method: "PUT", body: file.slice(from, Math.min(from + partSize, file.size)) });
      const etag = result.headers.get("ETag");
      if (!result.ok || !etag) throw new Error("O envio foi interrompido. Tente novamente.");
      return { PartNumber: partNumber, ETag: etag };
    }));
    parts.push(...uploaded);
    onProgress(`Enviando… ${Math.round((parts.length / partCount) * 100)}%`);
  }
  return postJson<SavedAsset>("/api/storage/multipart/complete", { ...fields, key, uploadId, parts });
}
