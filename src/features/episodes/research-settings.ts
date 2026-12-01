import { z } from "zod";

export const researchFields = [
  ["searchQuery", "Consulta de pesquisa", 500],
  ["editorialDirection", "Direção editorial", 10_000],
  ["researchNotes", "Notas da pesquisa", 20_000],
  ["sources", "Fontes e insumos", 20_000],
  ["factSheet", "Ficha técnica", 10_000],
] as const;

export const researchSettingsSchema = z.object({
  systemPrompt: z.string().trim().min(1).max(8_000),
  fields: z.record(z.enum(researchFields.map(([key]) => key)), z.boolean()),
});

export type ResearchSettings = z.infer<typeof researchSettingsSchema>;

export const defaultResearchSettings: ResearchSettings = {
  systemPrompt: [
    "Você pesquisa fatos para podcasts. Consulte fontes na web, diferencie fatos de incertezas, inclua URLs verificáveis e responda em português brasileiro.",
    "Pesquise o tema deste episódio. Organize os fatos confirmados em tópicos e indique o que falta verificar.",
  ].join("\n\n"),
  fields: {
    searchQuery: true,
    editorialDirection: true,
    researchNotes: true,
    sources: true,
    factSheet: true,
  },
};

type ResearchInputs = Partial<Record<keyof ResearchSettings["fields"], string>>;

export function enabledResearchInputs(fields: ResearchSettings["fields"], inputs: ResearchInputs): ResearchInputs {
  const enabled: ResearchInputs = {};
  for (const [key] of researchFields) {
    const value = inputs[key]?.trim();
    if (fields[key] && value) enabled[key] = value;
  }
  return enabled;
}
