import { asc, eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CalendarWorkspace } from "@/features/editorial-calendar/calendar-workspace";
import { auth } from "@/server/auth";
import { canUseDatabase, db } from "@/server/db";
import { episodeAssets, episodeStageHistory, episodes, programs, programBlocks } from "@/server/db/schema";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!auth || !canUseDatabase) {
    return <SetupNotice />;
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const ownerId = session.user.id;
  const [programRows, episodeRows] = await Promise.all([
    db.select().from(programs).where(eq(programs.ownerId, ownerId)).orderBy(asc(programs.name)),
    db.select().from(episodes).where(eq(episodes.ownerId, ownerId)).orderBy(asc(episodes.productionDate)),
  ]);
  const [blocks, history, assets] = await Promise.all([
    programRows.length ? db.select().from(programBlocks).where(inArray(programBlocks.programId, programRows.map((program) => program.id))) : Promise.resolve([]),
    episodeRows.length ? db.select().from(episodeStageHistory).where(inArray(episodeStageHistory.episodeId, episodeRows.map((episode) => episode.id))) : Promise.resolve([]),
    episodeRows.length ? db.select().from(episodeAssets).where(inArray(episodeAssets.episodeId, episodeRows.map((episode) => episode.id))) : Promise.resolve([]),
  ]);

  return <CalendarWorkspace
    userName={session.user.name}
    programs={programRows.map((program) => ({
      id: program.id,
      name: program.name,
      startDate: program.startDate,
      weekdays: program.weekdays,
      intro: program.intro,
      outro: program.outro,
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
      newsUrl: episode.newsUrl,
      description: episode.descriptionHtml,
      pauta: episode.pautaDocument,
      history: history.filter((item) => item.episodeId === episode.id)
        .sort((a, b) => a.position - b.position)
        .map((item) => ({ stage: item.stage, enteredAt: item.enteredAt?.toISOString() ?? null, completedAt: item.completedAt?.toISOString() ?? null })),
      assets: assets.filter((asset) => asset.episodeId === episode.id)
        .map((asset) => ({ id: asset.id, kind: asset.kind, altText: asset.altText })),
    }))}
  />;
}

function SetupNotice() {
  const required = [
    ["TURSO_DATABASE_URL", "Banco editorial"],
    ["TURSO_AUTH_TOKEN", "Acesso ao Turso"],
    ["BETTER_AUTH_SECRET", "Sessões e autenticação"],
    ["OPENROUTER_API_KEY", "Geração editorial com IA"],
    ["BETTER_AUTH_URL / APP_URL", "Endereço do app"],
    ["R2_ACCOUNT_ID / ACCESS_KEY / SECRET_KEY / BUCKET", "Armazenamento de áudio e imagens"],
  ];
  return <main className="setup-shell"><div className="setup-card"><BrandMark /><p className="eyebrow">Estrutura da aplicação pronta</p><h1>Conecte os serviços para iniciar o Audia.</h1><p className="setup-copy">Esta instalação não inclui episódios, podcasts ou arquivos de exemplo. Configure as chaves no Vercel e aplique as migrações do Turso para abrir seu workspace vazio.</p><div className="setup-list">{required.map(([key, label]) => <div key={key}><span className="setup-dot" /><div><strong>{label}</strong><code>{key}</code></div></div>)}</div><p className="setup-foot">A integração MCP do Audia permite consultar programas, episódios e links temporários dos arquivos. As variáveis estão documentadas em <code>.env.example</code>. Nenhum segredo deve ser enviado ao GitHub.</p></div></main>;
}

function BrandMark() {
  return <div className="brand-lockup"><span className="brand-mark">a</span><span>audia</span></div>;
}
