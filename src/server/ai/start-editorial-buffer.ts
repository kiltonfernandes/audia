import "server-only";

import { start } from "workflow/api";
import { editorialBuffer } from "@/workflows/editorial-buffer";

export async function startEditorialBuffer(ownerId: string, programId: string) {
  try {
    await start(editorialBuffer, [ownerId, programId]);
  } catch (error) {
    console.error("Unable to start the editorial buffer workflow.", error);
  }
}
