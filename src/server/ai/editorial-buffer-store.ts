import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import { coverSettingsSchema, defaultCoverSettings, type CoverSettings } from "@/features/episodes/cover-settings";
import { defaultEditorialSettings, type EditorialJob, type EditorialSettings } from "@/features/episodes/editorial-buffer-types";
import { db } from "@/server/db";
import { episodes } from "@/server/db/schema";
import { snakepitEditorialQueues, snakepitPipelineTraces } from "@/server/db/snakepit-schema";

export type EditorialTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export const editorialRunKind = "audia-editorial";
export const editorialTraces = snakepitPipelineTraces;
const programQueueId = (programId: string) => `audia-program:${programId}`;
const titleTemplateField = sql<string | null>`json_extract(${snakepitEditorialQueues.promptsOverride}, '$.audia_title_template')`;
type ProgramEditorialSettings = EditorialSettings & { titleTemplate: string };
const coverFields = {
  coverLabel: snakepitEditorialQueues.coverLabel,
  coverColor: snakepitEditorialQueues.coverColor,
  coverMode: snakepitEditorialQueues.coverMode,
  logoUrl: snakepitEditorialQueues.logoUrl,
  imageSearchQuery: snakepitEditorialQueues.imageSearchQuery,
};
export const editorialTraceId = (episodeId: string) => `audia-editorial:${episodeId}`;

export function editorialJob(row: typeof editorialTraces.$inferSelect): EditorialJob {
  const config = row.config as { force?: boolean };
  const result = row.result as { error?: string } | null;
  return {
    step: row.operation as EditorialJob["step"],
    status: row.status as EditorialJob["status"],
    force: Boolean(config.force),
    error: result?.error,
  };
}

export async function getEditorialSettings(programId: string, database: typeof db | EditorialTransaction = db): Promise<ProgramEditorialSettings> {
  const [row] = await database.select({
    autoGenerate: snakepitEditorialQueues.autoGenerate, bufferTarget: snakepitEditorialQueues.bufferReadyTarget,
    titleTemplate: titleTemplateField,
  }).from(snakepitEditorialQueues).where(eq(snakepitEditorialQueues.id, programQueueId(programId)));
  return { ...(row ?? defaultEditorialSettings), titleTemplate: row?.titleTemplate ?? "" };
}

export async function saveEditorialSettings(
  tx: EditorialTransaction, programId: string, startDate: string, settings: EditorialSettings, cover?: CoverSettings,
  titleTemplate?: string,
) {
  const values = { startDate, autoGenerate: settings.autoGenerate, bufferReadyTarget: settings.bufferTarget, updatedAt: new Date(), ...cover };
  await tx.insert(snakepitEditorialQueues).values({
    id: programQueueId(programId), ...values, promptsOverride: titleTemplate === undefined ? undefined : { audia_title_template: titleTemplate },
  }).onConflictDoUpdate({
    target: snakepitEditorialQueues.id,
    set: {
      ...values,
      ...(titleTemplate === undefined ? {} : {
        promptsOverride: sql`json_set(${snakepitEditorialQueues.promptsOverride}, '$.audia_title_template', ${titleTemplate})`,
      }),
    },
  });
}

export async function listEditorialSettings(programIds: string[]) {
  if (!programIds.length) return new Map<string, ProgramEditorialSettings & { coverSettings: CoverSettings }>();
  const rows = await db.select({
    id: snakepitEditorialQueues.id,
    autoGenerate: snakepitEditorialQueues.autoGenerate,
    bufferTarget: snakepitEditorialQueues.bufferReadyTarget,
    titleTemplate: titleTemplateField,
    ...coverFields,
  }).from(snakepitEditorialQueues).where(inArray(snakepitEditorialQueues.id, programIds.map(programQueueId)));
  return new Map(rows.map(({ id, autoGenerate, bufferTarget, titleTemplate, ...cover }) => {
    const parsed = coverSettingsSchema.safeParse({ ...cover, logoUrl: cover.logoUrl ?? "" });
    return [id.slice("audia-program:".length), {
      autoGenerate, bufferTarget, titleTemplate: titleTemplate ?? "", coverSettings: parsed.success ? parsed.data : defaultCoverSettings,
    }];
  }));
}

export async function enqueueEditorialEpisodes(tx: EditorialTransaction, ids: string[], force = false) {
  if (!ids.length) return;
  const rows = ids.map((id) => ({
      traceId: editorialTraceId(id), itemId: id, runKind: editorialRunKind,
      operation: "research", status: "queued", config: { force }, build: crypto.randomUUID(),
      env: null, result: null, startedAt: new Date(), finishedAt: null,
  }));
  if (!force) {
    await tx.insert(editorialTraces).values(rows);
    return;
  }
  for (const row of rows) {
    await tx.insert(editorialTraces).values(row).onConflictDoUpdate({ target: editorialTraces.traceId, set: row });
  }
}

export async function listEditorialJobs(ownerId: string) {
  return db.select({ episodeId: episodes.id, job: editorialTraces }).from(editorialTraces)
    .innerJoin(episodes, eq(episodes.id, editorialTraces.itemId))
    .where(and(eq(episodes.ownerId, ownerId), eq(editorialTraces.runKind, editorialRunKind)));
}
