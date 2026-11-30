export const openRouterBaseUrl = "https://openrouter.ai/api/v1";
export const openRouterDefaultSecret = "OPENROUTER_API_KEY";
export const openRouterSecretPattern = /^OPENROUTER_API_KEY(?:_[A-Z0-9]+)*$/;

export type AiEndpointKind = "research" | "execution";

export type AiEndpoint = {
  id: string;
  kind: AiEndpointKind;
  name: string;
  model: string;
  secretName: string;
  priority: number;
  active: boolean;
};
