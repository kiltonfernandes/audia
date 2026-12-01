import type { EditorialJob, EditorialSettings } from "@/features/episodes/editorial-buffer-types";
import type { CoverSettings } from "@/features/episodes/cover-settings";

export type ProgramBlock = { id: string; title: string; prompt: string };
export type PodcastProgram = EditorialSettings & {
  id: string;
  name: string;
  startDate: string;
  weekdays: number[];
  intro: string;
  outro: string;
  blocks: ProgramBlock[];
  coverSettings: CoverSettings;
  titleTemplate: string;
};
export type EpisodeStage = "pauta" | "recording" | "editing" | "publication" | "done";
export type EpisodeResearchDraft = {
  searchQuery: string;
  researchNotes: string;
  sources: string;
  editorialDirection: string;
  factSheet: string;
  revision: number | null;
};

export const emptyResearch: EpisodeResearchDraft = {
  searchQuery: "",
  researchNotes: "",
  sources: "",
  editorialDirection: "",
  factSheet: "",
  revision: null,
};

export type EpisodeCalendarItem = {
  id: string;
  programId: string;
  programName: string;
  number: number;
  title: string;
  date: string;
  stage: EpisodeStage;
  topicType: "album" | "news";
  topic: string;
  band: string;
  album: string;
  news: string;
  newsUrl: string | null;
  description: string;
  mentioned: string;
  pauta: string;
  editorialJob?: EditorialJob;
  research: EpisodeResearchDraft;
  publications: Record<string, string>;
  history: { stage: string; enteredAt: string | null; completedAt: string | null }[];
  assets: { id: string; kind: string; altText: string; publicUrl?: string; createdAt?: string }[];
};
