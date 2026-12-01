"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { coverSettingsSchema } from "@/features/episodes/cover-settings";
import { getCurrentUserId } from "@/server/auth/session";
import { saveEditorialSettings } from "@/server/ai/editorial-buffer-store";
import { startEditorialBuffer } from "@/server/ai/start-editorial-buffer";
import { db } from "@/server/db";
import { programBlocks, programs } from "@/server/db/schema";

const programInput = z.object({
  name: z.string().trim().min(1).max(100),
  startDate: z.iso.date(),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  intro: z.string().max(5000),
  outro: z.string().max(5000),
  autoGenerate: z.boolean(),
  bufferTarget: z.number().int().nonnegative(),
  titleTemplate: z.string().trim().max(300).optional(),
  coverSettings: coverSettingsSchema.optional(),
  blocks: z.array(z.object({ title: z.string().trim().min(1).max(100), prompt: z.string().trim().min(1).max(5000) })).max(30),
});

export type CreateProgramInput = z.infer<typeof programInput>;
export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

export async function saveProgram(raw: CreateProgramInput, programId?: string): Promise<ActionResult<{ id: string; name: string }>> {
  const parsed = programInput.safeParse(raw);
  if (!parsed.success || (programId !== undefined && !z.uuid().safeParse(programId).success)) {
    return { ok: false, error: "Confira o programa, a frequência e os blocos da pauta." };
  }
  const ownerId = await getCurrentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };

  const now = new Date();
  const id = programId ?? crypto.randomUUID();
  const { blocks, weekdays, autoGenerate, bufferTarget, titleTemplate, coverSettings, ...details } = parsed.data;
  const values = { ...details, weekdays: [...new Set(weekdays)].sort((a, b) => a - b), updatedAt: now };

  const result = await db.transaction<ActionResult<{ id: string; name: string }>>(async (tx) => {
    if (programId) {
      const [updated] = await tx.update(programs).set(values)
        .where(and(eq(programs.id, id), eq(programs.ownerId, ownerId))).returning({ id: programs.id });
      if (!updated) return { ok: false, error: "Programa não encontrado." };
      await tx.delete(programBlocks).where(eq(programBlocks.programId, id));
    } else {
      await tx.insert(programs).values({ ...values, id, ownerId, createdAt: now });
    }
    if (blocks.length) await tx.insert(programBlocks).values(blocks.map((block, position) => ({
      ...block, id: crypto.randomUUID(), programId: id, position, createdAt: now, updatedAt: now,
    })));
    await saveEditorialSettings(tx, id, details.startDate, { autoGenerate, bufferTarget }, coverSettings, titleTemplate);
    return { ok: true, data: { id, name: values.name } };
  });
  if (result.ok && programId && autoGenerate) await startEditorialBuffer(ownerId, id);
  return result;
}
