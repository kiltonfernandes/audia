import "server-only";

import { defaultResearchSettings } from "@/features/episodes/research-settings";
import {
  openRouterChatEndpoint,
  type AiEndpointKind,
} from "@/features/integrations/ai-endpoint-types";
import { listAiEndpoints } from "./endpoints";

type Completion = {
  text: string;
  sources: string[];
};

type OpenRouterPayload = {
  choices?: {
    message?: {
      content?: string | { type: string; text?: string }[];
      annotations?: { type: string; url_citation?: { url?: string } }[];
      citations?: string[];
    };
  }[];
  citations?: string[];
};

export async function requestOpenRouter(
  model: string,
  prompt: string,
  mode: AiEndpointKind | "test",
  timeout: number,
  systemPrompt?: string,
): Promise<Completion> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) throw new Error("Configure OPENROUTER_API_KEY no Vercel.");

  const signal = AbortSignal.timeout(timeout);
  // Sonar already searches the web. Other research models use OpenRouter's search tool.
  const webSearch = mode === "research" && !model.startsWith("perplexity/sonar");
  const system = mode === "research"
    ? systemPrompt ?? defaultResearchSettings.systemPrompt
    : "Você é assistente editorial de podcasts. Escreva em português brasileiro, siga o formato solicitado e não invente fatos ou fontes. Quando faltarem informações, sinalize isso claramente.";
  try {
    const response = await fetch(openRouterChatEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.APP_URL ?? "http://localhost:3000",
        "X-Title": "Audia",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
        ...(webSearch ? { tools: [{ type: "openrouter:web_search" }] } : {}),
        ...(mode === "test" ? { max_tokens: 64 } : {}),
      }),
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok) throw new Error(`OpenRouter retornou HTTP ${response.status}.`);
    const payload = await response.json() as OpenRouterPayload;
    const message = payload.choices?.[0]?.message;
    const content = message?.content;
    const text = typeof content === "string" ? content.trim() : Array.isArray(content)
      ? content.map((part) => part?.text ?? "").join("").trim()
      : "";
    if (!text) throw new Error("O modelo retornou uma resposta vazia.");
    const urls = [
      ...(Array.isArray(payload.citations) ? payload.citations : []),
      ...(Array.isArray(message?.citations) ? message.citations : []),
      ...(Array.isArray(message?.annotations) ? message.annotations
        .filter((item) => item?.type === "url_citation").map((item) => item.url_citation?.url) : []),
    ];
    const sources = [...new Set(urls.filter((url): url is string =>
      typeof url === "string" && url.length <= 2048 && /^https?:\/\//i.test(url) && URL.canParse(url),
    ))].slice(0, 12);
    return { text, sources };
  } catch (error) {
    if (signal.aborted) throw new Error("O modelo demorou para responder.");
    if (error instanceof TypeError || error instanceof SyntaxError) {
      throw new Error("Não foi possível receber uma resposta válida do OpenRouter.");
    }
    throw error;
  }
}

export async function completeWithOpenRouter(ownerId: string, kind: AiEndpointKind, prompt: string, systemPrompt?: string): Promise<Completion> {
  const endpoints = await listAiEndpoints(ownerId, kind);
  if (endpoints.length === 0 && kind === "execution") {
    const model = process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
    return requestOpenRouter(model, prompt, kind, 45_000);
  }

  const queue = endpoints.filter((endpoint) => endpoint.active);
  const label = kind === "research" ? "pesquisa" : "escrita";
  if (queue.length === 0) throw new Error(`Configure um endpoint ativo na fila de ${label} em Configurações.`);

  const failures: string[] = [];
  const deadline = Date.now() + 100_000;
  for (const endpoint of queue) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    try {
      const timeout = Math.min(remaining, kind === "research" ? 42_000 : 32_000);
      return await requestOpenRouter(endpoint.model, prompt, kind, timeout, systemPrompt);
    } catch (error) {
      failures.push(`${endpoint.model}: ${error instanceof Error ? error.message : "Módulo indisponível."}`);
    }
  }
  throw new Error(`A fila de ${label} não concluiu a solicitação. ${failures.slice(0, 3).join(" ")}`);
}
