export const defaultEditorialSettings = { autoGenerate: true, bufferTarget: 3 };

export type EditorialSettings = typeof defaultEditorialSettings;
export type EditorialStep = "research" | "pauta" | "description";
export type EditorialStatus = "queued" | "running" | "ready" | "failed";
export type EditorialJob = { step: EditorialStep; status: EditorialStatus; force: boolean; error?: string };

export const editorialStepLabels: Record<EditorialStep, string> = {
  research: "Pesquisa",
  pauta: "Pauta",
  description: "Descrição",
};

export function hasUnrecordedPauta(stage: string, job?: EditorialJob) {
  return (stage === "pauta" || stage === "recording")
    && (job ? job.status === "ready" || job.step === "description" : stage === "recording");
}
