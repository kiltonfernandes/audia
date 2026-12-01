import { getStepMetadata } from "workflow";
import { processEditorialStep } from "@/server/ai/editorial-buffer-worker";

export async function editorialBuffer(ownerId: string, programId: string) {
  "use workflow";

  while (await processNextStep(ownerId, programId)) {
    // Each iteration checkpoints one editorial step in Turso.
  }
}

async function processNextStep(ownerId: string, programId: string) {
  "use step";

  return processEditorialStep(ownerId, programId, getStepMetadata().stepId);
}
