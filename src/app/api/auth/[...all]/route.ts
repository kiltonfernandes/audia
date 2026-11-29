import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/server/auth";

const handler = auth ? toNextJsHandler(auth) : null;

function unavailable() {
  return Response.json(
    { error: "A configuração do login está pendente. Confira a tela inicial do Audia." },
    { status: 503 },
  );
}

export function GET(request: Request) {
  return handler ? handler.GET(request) : unavailable();
}

export function POST(request: Request) {
  return handler ? handler.POST(request) : unavailable();
}
