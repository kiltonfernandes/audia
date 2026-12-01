import "server-only";

import { lookup } from "node:dns/promises";
import { get as httpGet, type IncomingMessage } from "node:http";
import { get as httpsGet } from "node:https";
import { BlockList, isIP } from "node:net";

const blocked = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(address, prefix, "ipv4");
}
blocked.addAddress("168.63.129.16", "ipv4");
for (const [address, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) {
  blocked.addSubnet(address, prefix, "ipv6");
}
const globalIpv6 = new BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");
const maxBytes = 4 * 1024 * 1024;

export function isPublicImageAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  return family === 6 && globalIpv6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

async function getImageResponse(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  if (!["http:", "https:"].includes(url.protocol) || url.port || url.username || url.password) {
    throw new Error("Use um endereço público HTTP ou HTTPS para a imagem.");
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  // Resolve and pin the address used by the socket. Every redirect repeats this check.
  const addresses = await lookup(hostname, { all: true });
  const address = addresses.find((candidate) => candidate.family === 4) ?? addresses[0];
  if (!address || addresses.some((candidate) => !isPublicImageAddress(candidate.address))) {
    throw new Error("Use um endereço público para a imagem.");
  }
  const get = url.protocol === "https:" ? httpsGet : httpGet;
  return new Promise((resolve, reject) => {
    const request = get(url, {
      agent: false,
      family: address.family,
      lookup: (_hostname, options, callback) => {
        if (options.all) callback(null, [address]);
        else callback(null, address.address, address.family);
      },
      signal,
      headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif", "User-Agent": "Audia/1.0" },
    }, resolve);
    request.once("error", reject);
  });
}

export async function readRemoteImage(source: string) {
  let url = new URL(source);
  const signal = AbortSignal.timeout(8_000);
  for (let redirect = 0; redirect <= 3; redirect++) {
    const response = await getImageResponse(url, signal);
    const status = response.statusCode ?? 0;
    if (status >= 300 && status < 400 && response.headers.location) {
      response.destroy();
      url = new URL(response.headers.location, url);
      continue;
    }
    const type = response.headers["content-type"]?.split(";")[0]?.toLowerCase();
    if (status !== 200 || !type || !/^image\/(avif|webp|png|jpeg|gif)$/.test(type)) {
      response.destroy();
      throw new Error("O link não retornou um arquivo de imagem válido.");
    }
    if (Number(response.headers["content-length"]) > maxBytes) {
      response.destroy();
      throw new Error("A imagem remota deve ter até 4 MB.");
    }
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of response as AsyncIterable<Buffer>) {
      length += chunk.length;
      if (length > maxBytes) throw new Error("A imagem remota deve ter até 4 MB.");
      chunks.push(chunk);
    }
    return { type, bytes: Uint8Array.from(Buffer.concat(chunks)) };
  }
  throw new Error("O link da imagem redirecionou muitas vezes.");
}
