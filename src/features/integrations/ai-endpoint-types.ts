export const openRouterChatEndpoint = "https://openrouter.ai/api/v1/chat/completions";

export function normalizeOpenRouterEndpoint(value: string): string | null {
  return /^https:\/\/openrouter\.ai\/api\/v1(?:\/chat\/completions)?\/?$/.test(value.trim())
    ? openRouterChatEndpoint
    : null;
}

export type AiEndpointKind = "research" | "execution";

export type AiEndpoint = {
  id: string;
  kind: AiEndpointKind;
  model: string;
  priority: number;
  active: boolean;
};
