export type ProgramBlock = { id: string; title: string; prompt: string };
export type PodcastProgram = {
  id: string;
  name: string;
  startDate: string;
  weekdays: number[];
  intro: string;
  outro: string;
  blocks: ProgramBlock[];
};
export type EpisodeStage = "pauta" | "recording" | "editing" | "publication" | "done";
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
  newsUrl: string | null;
  description: string;
  mentioned: string;
  pauta: string;
  publications: Record<string, string>;
  history: { stage: string; enteredAt: string | null; completedAt: string | null }[];
  assets: { id: string; kind: string; altText: string; publicUrl?: string }[];
};
