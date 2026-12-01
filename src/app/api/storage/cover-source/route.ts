import { z } from "zod";
import { getCurrentUserId } from "@/server/auth/session";
import { readRemoteImage } from "@/server/storage/remote-image";

export const runtime = "nodejs";
const input = z.object({ url: z.url({ protocol: /^https?$/ }).max(2000) });

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return Response.json({ error: "Origem inválida." }, { status: 403 });
  if (!await getCurrentUserId()) return Response.json({ error: "Sua sessão expirou." }, { status: 401 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Informe o endereço direto da imagem." }, { status: 400 });

  try {
    const { bytes, type } = await readRemoteImage(parsed.data.url);
    return new Response(bytes, { headers: {
      "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return Response.json({ error: "Não foi possível abrir esse link. Use uma imagem pública de até 4 MB." }, { status: 422 });
  }
}
