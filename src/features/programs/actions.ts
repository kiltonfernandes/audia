"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { programBlocks, programs } from "@/server/db/schema";

const programInput = z.object({
  name: z.string().trim().min(1).max(100),
  startDate: z.iso.date(),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  intro: z.string().max(5000),
  outro: z.string().max(5000),
  blocks: z.array(z.object({ title: z.string().trim().min(1).max(100), prompt: z.string().trim().min(1).max(5000) })).max(30),
});

export type CreateProgramInput = z.infer<typeof programInput>;
export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function currentUserId() {
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function createProgram(raw: CreateProgramInput): Promise<ActionResult<{ id: string; name: string }>> {
  const parsed = programInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Confira o nome, a frequência e os blocos do programa." };
  const ownerId = await currentUserId();
  if (!ownerId) return { ok: false, error: "Sua sessão expirou. Entre novamente." };

  const now = new Date();
  const id = crypto.randomUUID();
  const [program] = await db.insert(programs).values({
    id,
    ownerId,
    name: parsed.data.name,
    startDate: parsed.data.startDate,
    weekdays: [...new Set(parsed.data.weekdays)].sort((a, b) => a - b),
    intro: parsed.data.intro,
    outro: parsed.data.outro,
    createdAt: now,
    updatedAt: now,
  }).returning({ id: programs.id, name: programs.name });

  if (parsed.data.blocks.length) {
    await db.insert(programBlocks).values(parsed.data.blocks.map((block, position) => ({
      id: crypto.randomUUID(),
      programId: id,
      position,
      title: block.title,
      prompt: block.prompt,
      createdAt: now,
      updatedAt: now,
    })));
  }
  return { ok: true, data: program };
}
