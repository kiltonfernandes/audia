import type { ResearchSettings } from "@/features/episodes/research-settings";
import type { ActionResult } from "@/features/programs/actions";

export type OpenRouterOperation =
  | { kind: "research"; episodeId: string; inputs: Partial<Record<keyof ResearchSettings["fields"], string>> }
  | { kind: "pauta" | "description" | "mentioned"; episodeId: string }
  | { kind: "test"; endpointId: string };

export type OpenRouterResult = ActionResult<{ content: string; sources?: string[] }>;

export type OpenRouterUpdate = {
  stage: "sending" | "received";
  model: string;
  attempt: number;
};

export type OpenRouterEvent =
  | { type: "progress"; update: OpenRouterUpdate }
  | { type: "result"; result: OpenRouterResult };

export type OpenRouterProgress = {
  signal: AbortSignal;
  report: (update: OpenRouterUpdate) => void;
};
