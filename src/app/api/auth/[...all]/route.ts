import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/server/auth";

const handler = auth ? toNextJsHandler(auth) : null;

function unavailable() {
  return Response.json(
    { error: "Configure o Turso e BETTER_AUTH_SECRET para ativar a autenticação." },
    { status: 503 },
  );
}

export function GET(request: Request) {
  return handler ? handler.GET(request) : unavailable();
}

export function POST(request: Request) {
  return handler ? handler.POST(request) : unavailable();
}
