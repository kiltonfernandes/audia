import { asc, eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CalendarWorkspace } from "@/features/editorial-calendar/calendar-workspace";
import { emptyResearch } from "@/features/editorial-calendar/types";
import { SetupNotice } from "@/features/auth/setup-notice";
import { auth, authSetupIssues } from "@/server/auth";
import { getResearchSettings } from "@/server/ai/prompt-settings";
import { defaultEditorialSettings } from "@/features/episodes/editorial-buffer-types";
import { defaultCoverSettings } from "@/features/episodes/cover-settings";
import { editorialJob, listEditorialJobs, listEditorialSettings } from "@/server/ai/editorial-buffer-store";
import { db } from "@/server/db";
import { episodeAssets, episodePublications, episodeResearch, episodeStageHistory, episodes, programs, programBlocks } from "@/server/db/schema";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!auth) {
    return <SetupNotice variables={authSetupIssues} />;
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const ownerId = session.user.id;
  const [programRows, episodeRows, researchSettings] = await Promise.all([
    db.select().from(programs).where(eq(programs.ownerId, ownerId)).orderBy(asc(programs.name)),
    db.select().from(episodes).where(eq(episodes.ownerId, ownerId)).orderBy(asc(episodes.productionDate)),
    getResearchSettings(ownerId),
  ]);
  const [blocks, history, assets, publications, research, automation, editorialJobs] = await Promise.all([
    programRows.length ? db.select().from(programBlocks).where(inArray(programBlocks.programId, programRows.map((program) => program.id))) : Promise.resolve([]),
    episodeRows.length ? db.select().from(episodeStageHistory).where(inArray(episodeStageHistory.episodeId, episodeRows.map((episode) => episode.id))) : Promise.resolve([]),
    episodeRows.length ? db.select().from(episodeAssets).where(inArray(episodeAssets.episodeId, episodeRows.map((episode) => episode.id))) : Promise.resolve([]),
    episodeRows.length ? db.select().from(episodePublications).where(inArray(episodePublications.episodeId, episodeRows.map((episode) => episode.id))) : Promise.resolve([]),
    episodeRows.length ? db.select().from(episodeResearch).where(inArray(episodeResearch.episodeId, episodeRows.map((episode) => episode.id))) : Promise.resolve([]),
    listEditorialSettings(programRows.map(({ id }) => id)),
    episodeRows.length ? listEditorialJobs(ownerId) : Promise.resolve([]),
  ]);
  const researchByEpisode = new Map(research.map(({ episodeId, updatedAt, ...fields }) => [
    episodeId, { ...fields, revision: updatedAt.getTime() },
  ]));
  const jobsByEpisode = new Map(editorialJobs.map(({ episodeId, job }) => [episodeId, editorialJob(job)]));

  return <CalendarWorkspace
    userName={session.user.name}
    researchFields={researchSettings.fields}
    programs={programRows.map((program) => ({
      id: program.id,
      name: program.name,
      startDate: program.startDate,
      weekdays: program.weekdays,
      intro: program.intro,
      outro: program.outro,
      ...(automation.get(program.id) ?? { ...defaultEditorialSettings, coverSettings: defaultCoverSettings, titleTemplate: "" }),
      blocks: blocks.filter((block) => block.programId === program.id)
        .sort((a, b) => a.position - b.position)
        .map(({ id, title, prompt }) => ({ id, title, prompt })),
    }))}
    episodes={episodeRows.map((episode) => ({
      id: episode.id,
      programId: episode.programId,
      programName: programRows.find((program) => program.id === episode.programId)?.name ?? "Podcast",
      number: episode.episodeNumber,
      title: episode.title,
      date: episode.productionDate,
      stage: episode.currentStage,
      topicType: episode.topicType,
      topic: episode.topicType === "news" ? episode.news ?? "" : [episode.band, episode.album].filter(Boolean).join(" — "),
      band: episode.band ?? "",
      album: episode.album ?? "",
      news: episode.news ?? "",
      newsUrl: episode.newsUrl,
      description: episode.descriptionHtml,
      mentioned: episode.mentionedHtml,
      pauta: episode.pautaDocument,
      editorialJob: jobsByEpisode.get(episode.id),
      research: researchByEpisode.get(episode.id) ?? emptyResearch,
      publications: Object.fromEntries(publications.filter((item) => item.episodeId === episode.id && item.url)
        .map((item) => [item.platform, item.url!])),
      history: history.filter((item) => item.episodeId === episode.id)
        .sort((a, b) => a.position - b.position)
        .map((item) => ({ stage: item.stage, enteredAt: item.enteredAt?.toISOString() ?? null, completedAt: item.completedAt?.toISOString() ?? null })),
      assets: assets.filter((asset) => asset.episodeId === episode.id)
        .map((asset) => ({
          id: asset.id,
          kind: asset.kind,
          altText: asset.altText,
          createdAt: asset.createdAt.toISOString(),
          ...(!asset.storageKey && /^https?:\/\//i.test(asset.url) ? { publicUrl: asset.url } : {}),
        })),
    }))}
  />;
}
