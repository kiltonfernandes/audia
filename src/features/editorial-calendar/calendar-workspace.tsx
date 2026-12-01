"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, addMonths, endOfMonth, format, getDay, isSameDay, startOfMonth, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Moon, Plus, Search, Settings2, Sun, Trash2, X } from "lucide-react";
import { createAlbumBatch, createEpisode, completeCurrentStage, deleteEpisode, type CreateEpisodeInput } from "@/features/episodes/actions";
import { coverColors, defaultCoverSettings, type CoverSettings } from "@/features/episodes/cover-settings";
import type { EditorialField } from "@/features/episodes/editorial-actions";
import { retryEditorialJob } from "@/features/episodes/editorial-buffer-actions";
import { defaultEditorialSettings, editorialStepLabels, hasUnrecordedPauta } from "@/features/episodes/editorial-buffer-types";
import { getProductionDates } from "@/features/episodes/production-schedule";
import type { ResearchSettings } from "@/features/episodes/research-settings";
import { saveProgram, type CreateProgramInput } from "@/features/programs/actions";
import { EpisodeDetailsForm, EpisodePublications, EpisodeTextEditor } from "./episode-editor";
import { EpisodeImagesPanel } from "./episode-images";
import { EpisodeRecorder } from "./episode-recorder";
import { EpisodeResearchPanel } from "./episode-research";
import { uploadEpisodeAsset } from "./episode-upload";
import { emptyResearch, type EpisodeCalendarItem, type EpisodeStage, type PodcastProgram } from "./types";

const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const stageLabels: Record<EpisodeStage, string> = { pauta: "Pauta", recording: "Gravação", editing: "Edição", publication: "Publicação", done: "Concluído" };
const stageOrder: EpisodeStage[] = ["pauta", "recording", "editing", "publication", "done"];
const stageColors: Record<EpisodeStage, string> = { pauta: "stage-plan", recording: "stage-record", editing: "stage-edit", publication: "stage-publish", done: "stage-done" };

function suggestProductionDate(program?: PodcastProgram) {
  const today = new Date();
  const start = program && program.startDate > format(today, "yyyy-MM-dd") ? new Date(`${program.startDate}T12:00:00`) : today;
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDays(start, offset);
    if (!program || program.weekdays.includes(getDay(candidate))) return format(candidate, "yyyy-MM-dd");
  }
  return format(start, "yyyy-MM-dd");
}

export function CalendarWorkspace({ userName, researchFields, programs: initialPrograms, episodes: initialEpisodes }: {
  userName: string;
  researchFields: ResearchSettings["fields"];
  programs: PodcastProgram[];
  episodes: EpisodeCalendarItem[];
}) {
  const router = useRouter();
  const [programs, setPrograms] = useState(initialPrograms);
  const [episodes, setEpisodes] = useState(initialEpisodes);
  const [anchor, setAnchor] = useState(new Date());
  const [range, setRange] = useState("1m");
  const [programFilter, setProgramFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [view, setView] = useState<"calendar" | "board" | "list">("calendar");
  const [group, setGroup] = useState("none");
  const [activeEpisode, setActiveEpisode] = useState<EpisodeCalendarItem | null>(null);
  const [modal, setModal] = useState<"program" | "programs" | "episode" | "batch" | null>(null);
  const [programToEdit, setProgramToEdit] = useState<PodcastProgram>();
  const [episodeProgramId, setEpisodeProgramId] = useState<string>();
  const [theme, setTheme] = useState("contrast-light");
  const [toast, setToast] = useState("");
  const [busy, startTransition] = useTransition();

  useEffect(() => {
    const saved = window.localStorage.getItem("audia-theme");
    if (saved && ["contrast-light", "light", "dark", "contrast"].includes(saved)) startTransition(() => setTheme(saved));
  }, [startTransition]);

  useEffect(() => {
    startTransition(() => {
      setPrograms(initialPrograms);
      setEpisodes(initialEpisodes);
      setActiveEpisode((open) => open ? initialEpisodes.find(({ id }) => id === open.id) ?? open : null);
    });
  }, [initialPrograms, initialEpisodes, startTransition]);

  const readyByProgram = useMemo(() => {
    const ready = new Map<string, number>();
    for (const episode of episodes) {
      if (hasUnrecordedPauta(episode.stage, episode.editorialJob)) ready.set(episode.programId, (ready.get(episode.programId) ?? 0) + 1);
    }
    return ready;
  }, [episodes]);
  const hasEditorialWork = episodes.some(({ programId, editorialJob: job, stage }) => {
    if (job?.status === "running") return true;
    if (job?.status !== "queued") return false;
    const program = programs.find(({ id }) => id === programId);
    if (!program?.autoGenerate) return false;
    return job.force || job.step !== "research" || ((stage === "pauta" || stage === "recording")
      && (program.bufferTarget === 0 || (readyByProgram.get(programId) ?? 0) < program.bufferTarget));
  });

  useEffect(() => {
    if (!hasEditorialWork) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasEditorialWork, router]);

  function cycleTheme() {
    const themes = ["contrast-light", "light", "dark", "contrast"];
    const next = themes[(themes.indexOf(theme) + 1) % themes.length];
    setTheme(next);
    window.localStorage.setItem("audia-theme", next);
  }

  const bounds = useMemo(() => {
    if (["3d", "1w", "2w"].includes(range)) {
      const start = range === "3d" ? addDays(anchor, -1) : startOfWeek(anchor, { weekStartsOn: 0 });
      return { start, end: addDays(start, range === "3d" ? 2 : range === "2w" ? 13 : 6) };
    }
    const count = range === "3m" ? 3 : range === "6m" ? 6 : range === "1y" ? 12 : 1;
    const start = range === "1m" ? startOfMonth(anchor) : startOfMonth(new Date(anchor.getFullYear(), Math.floor(anchor.getMonth() / count) * count, 1));
    return { start, end: endOfMonth(addMonths(start, count - 1)) };
  }, [anchor, range]);

  const start = format(bounds.start, "yyyy-MM-dd");
  const end = format(bounds.end, "yyyy-MM-dd");
  const query = search.trim().toLocaleLowerCase("pt-BR");
  const filteredEpisodes = episodes.filter((episode) => episode.date >= start && episode.date <= end
    && (!programFilter || episode.programId === programFilter)
    && (!stageFilter || episode.stage === stageFilter)
    && (!topicFilter || episode.topicType === topicFilter)
    && (!query || [episode.title, episode.programName, episode.topic].some((value) => value.toLocaleLowerCase("pt-BR").includes(query)))
  ).sort((a, b) => a.date.localeCompare(b.date) || a.number - b.number);
  const days = useMemo(() => {
    if (range === "1m") {
      const first = startOfWeek(startOfMonth(anchor), { weekStartsOn: 0 });
      return Array.from({ length: 42 }, (_, i) => addDays(first, i));
    }
    const count = range === "3d" ? 3 : range === "1w" ? 7 : range === "2w" ? 14 : range === "3m" ? 3 : range === "6m" ? 6 : range === "1y" ? 12 : 0;
    if (count > 0 && ["3d", "1w", "2w"].includes(range)) return Array.from({ length: count }, (_, i) => addDays(bounds.start, i));
    return [];
  }, [anchor, bounds.start, range]);

  const title = range === "1m" ? format(anchor, "LLLL yyyy", { locale: ptBR }) : `${format(bounds.start, "d MMM", { locale: ptBR })} – ${format(bounds.end, "d MMM yyyy", { locale: ptBR })}`;

  function showToast(message: string) { setToast(message); window.setTimeout(() => setToast(""), 2400); }
  function movePeriod(direction: number) {
    const dayStep = range === "3d" ? 3 : range === "1w" ? 7 : range === "2w" ? 14 : 0;
    const monthStep = range === "1m" ? 1 : range === "3m" ? 3 : range === "6m" ? 6 : 12;
    setAnchor(dayStep ? addDays(anchor, dayStep * direction) : addMonths(anchor, monthStep * direction));
  }

  function openNewProgram() {
    setProgramToEdit(undefined);
    setModal("program");
  }

  function onSaveProgram(input: CreateProgramInput) {
    startTransition(async () => {
      try {
        const result = await saveProgram(input, programToEdit?.id);
        if (!result.ok || !result.data) { showToast(result.ok ? "O Audia não retornou o programa." : result.error); return; }
        const program = { ...input, ...result.data, coverSettings: input.coverSettings ?? defaultCoverSettings, blocks: input.blocks.map((block) => ({ ...block, id: crypto.randomUUID() })) };
        setPrograms((all) => programToEdit ? all.map((item) => item.id === program.id ? program : item) : [...all, program]);
        if (!programToEdit) setEpisodeProgramId(program.id);
        setModal(programToEdit ? "programs" : "episode");
        showToast(programToEdit ? "Programa atualizado." : "Programa salvo. Vamos criar o primeiro episódio.");
        router.refresh();
      } catch {
        showToast("Não foi possível salvar o programa.");
      }
    });
  }

  function onCreateEpisode(input: CreateEpisodeInput) {
    startTransition(async () => {
      const result = await createEpisode(input);
      if (!result.ok) { showToast(result.error); return; }
      if (!result.data) { showToast("O episódio foi salvo, mas a resposta veio incompleta. Atualize a página."); router.refresh(); return; }
      const program = programs.find((item) => item.id === input.programId);
      const { productionDate } = result.data;
      if (program) {
        const { id, title, number, pauta, queued } = result.data;
        setEpisodes((current) => [...current, {
          id,
          programId: program.id,
          programName: program.name,
          number,
          title,
          date: productionDate,
          stage: "pauta",
          topicType: input.topicType,
          topic: input.topicType === "album" ? `${input.band} — ${input.album}` : `Notícia: ${input.news}`,
          band: input.band,
          album: input.album,
          news: input.news,
          newsUrl: input.newsUrl || null,
          description: "",
          mentioned: "",
          pauta,
          editorialJob: queued ? { status: "queued", step: "research", force: false } : undefined,
          research: emptyResearch,
          publications: {},
          history: [{ stage: "pauta", enteredAt: new Date().toISOString(), completedAt: null }],
          assets: [],
        }]);
      }
      setModal(null);
      const scheduledDay = new Date(`${productionDate}T12:00:00`);
      if (productionDate < start || productionDate > end) setAnchor(scheduledDay);
      showToast(`Episódio agendado para ${format(scheduledDay, "dd/MM/yyyy")}.`);
      router.refresh();
    });
  }

  function onDeleteEpisode(episode: EpisodeCalendarItem) {
    if (!window.confirm(`Excluir o episódio “${episode.title}” e seus dados do Audia?`)) return;
    startTransition(async () => {
      try {
        const result = await deleteEpisode(episode.id);
        if (!result.ok) { showToast(result.error); return; }
        setEpisodes((current) => current.filter(({ id }) => id !== episode.id));
        setActiveEpisode(null);
        showToast("Episódio excluído.");
        router.refresh();
      } catch {
        showToast("Não foi possível excluir o episódio.");
      }
    });
  }

  function onCompleteStage(episodeId: string, stage: EpisodeStage) {
    startTransition(async () => {
      const result = await completeCurrentStage(episodeId, stage);
      if (!result.ok) { showToast(result.error); return; }
      if (result.data) {
        const now = new Date().toISOString();
        setEpisodes(episodes.map((episode) => episode.id !== episodeId ? episode : {
          ...episode,
          stage: result.data?.nextStage as EpisodeStage,
          history: episode.history.map((item) => item.stage === episode.stage ? { ...item, completedAt: now } : item).concat(result.data?.nextStage !== "done" ? [{ stage: result.data?.nextStage ?? "", enteredAt: now, completedAt: null }] : []),
        }));
      }
      showToast("Etapa concluída e registrada.");
      setActiveEpisode(null);
      router.refresh();
    });
  }

  const grouped = group === "none" ? null : filteredEpisodes.reduce<Record<string, number>>((acc, episode) => {
    const key = group === "stage" ? episode.stage : episode.programId;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  return <div className="app-shell" data-theme={theme}>
    <aside className="sidebar"><Link href="/" className="brand-lockup"><span className="brand-mark">a</span><span>audia</span></Link><button className="workspace-switcher"><span className="workspace-avatar">{userName.slice(0,1).toUpperCase()}</span><span><b>{userName}</b><small>Workspace pessoal</small></span><ChevronRight size={15} /></button><p className="nav-caption">Workspace</p><nav className="main-nav"><Link className="active" href="/"><CalendarDays size={16} />Produção editorial</Link><button onClick={() => setModal("programs")}><span className="nav-plus">＋</span>Programas</button></nav><div className="sidebar-bottom"><button className="theme-button" onClick={cycleTheme}><Sun size={15} /> Aparência <span>{theme === "contrast-light" ? "Contraste claro" : theme === "light" ? "Claro" : theme === "dark" ? "Escuro" : "Alto contraste"}</span>{theme === "dark" || theme === "contrast" ? <Moon size={14} /> : null}</button><Link href="/settings/integrations" className="settings-link"><Settings2 size={16} /> Configurações e integrações</Link><div className="profile-row"><span className="profile-avatar">{userName.slice(0,1).toUpperCase()}</span><span><b>{userName}</b><small>Produtor</small></span></div></div></aside>
    <main className="main-panel"><header className="topline"><div className="breadcrumb">Workspace <span>/</span> <b>Produção editorial</b></div><div className="top-actions"><button className="icon-button" title="Busca" onClick={() => setShowSearch(!showSearch)} aria-pressed={showSearch} aria-label="Buscar episódios"><Search size={16} /></button><button className="icon-button" title="Ajuda" onClick={() => showToast("Audia · planejamento de podcast")}><CircleHelp size={16} /></button></div></header>
      <section className="page-heading"><div><p className="eyebrow">Seu estúdio, em um só lugar</p><h1>Produção editorial</h1><p>Planeje pautas, gravações, edições e publicações do seu podcast.</p></div><div className="heading-actions"><button className="button-secondary" onClick={() => setModal("programs")}>Programas</button><button className="button-primary" onClick={() => programs.length ? setModal("episode") : openNewProgram()}><Plus size={16} />Adicionar episódio</button></div></section>
      <div className="calendar-toolbar"><div className="range-switch">{[["3d","3 dias"],["1w","1 semana"],["2w","2 semanas"],["1m","Mês"],["3m","3 meses"],["6m","6 meses"],["1y","Ano"]].map(([id,label])=><button key={id} onClick={()=>setRange(id)} className={range===id?"selected":""}>{label}</button>)}</div><div className="date-nav"><button className="button-secondary" onClick={()=>setAnchor(new Date())}>Hoje</button><button className="icon-button" aria-label="Período anterior" onClick={()=>movePeriod(-1)}><ChevronLeft size={17}/></button><button className="icon-button" aria-label="Próximo período" onClick={()=>movePeriod(1)}><ChevronRight size={17}/></button></div></div>
      <div className="calendar-tools">
        <div className="filter-controls">
          <label>Programa<select value={programFilter} onChange={(event) => setProgramFilter(event.target.value)}>
            <option value="">Todos</option>{programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
          </select></label>
          <label>Etapa<select value={stageFilter} onChange={(event) => setStageFilter(event.target.value)}>
            <option value="">Todas</option>{stageOrder.map((stage) => <option key={stage} value={stage}>{stageLabels[stage]}</option>)}
          </select></label>
          <label>Tema<select value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)}>
            <option value="">Todos</option><option value="album">Banda e álbum</option><option value="news">Notícia</option>
          </select></label>
          <label>Agrupar por<select value={group} onChange={(event) => setGroup(event.target.value)}>
            <option value="none">Sem agrupamento</option><option value="stage">Etapa</option><option value="program">Programa</option>
          </select></label>
        </div>
        <span className="result-count">{filteredEpisodes.length} episódios</span>
      </div>
      <div className="calendar-tools">
        <div className="range-switch" aria-label="Visualização editorial">
          {([["calendar", "Calendário"], ["board", "Fluxo"], ["list", "Lista"]] as const).map(([id, label]) =>
            <button key={id} className={view === id ? "selected" : ""} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
          )}
        </div>
        {showSearch && <label className="episode-search">Buscar no período<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Título, tema ou programa" /></label>}
        {programs.length > 0 && <button className="button-secondary" onClick={() => setModal("batch")}>Adicionar álbuns em lote</button>}
      </div>
      {grouped && view === "calendar" && <div className="group-chips">
        {Object.entries(grouped).map(([key, count]) => <span key={key}>{group === "stage" ? stageLabels[key as EpisodeStage] : programs.find((program) => program.id === key)?.name} · {count}</span>)}
      </div>}
      <section className="calendar-card">
        <header className="calendar-card-head">
          <h2>{title}</h2><span>{format(bounds.start, "d MMM", { locale: ptBR })} – {format(bounds.end, "d MMM yyyy", { locale: ptBR })}</span>
        </header>
        {view === "calendar" && (["3m", "6m", "1y"].includes(range)
          ? <div className="mini-months">
            {Array.from({ length: range === "3m" ? 3 : range === "6m" ? 6 : 12 }, (_, index) => addMonths(bounds.start, index)).map((date, index) =>
              <MiniMonth key={index} date={date} episodes={filteredEpisodes} onSelect={(day) => { setAnchor(day); setRange("1m"); }} />
            )}
          </div>
          : <div className={`calendar-grid ${range !== "1m" ? "compact-grid" : ""}`} style={{ "--columns": range === "3d" ? 3 : 7 } as React.CSSProperties}>
            {days.slice(0, range === "3d" ? 3 : 7).map((day) => <div className="weekday" key={day.toISOString()}>{weekdayLabels[getDay(day)]}</div>)}
            {days.map((day) => {
              const key = format(day, "yyyy-MM-dd");
              const today = isSameDay(day, new Date());
              const outside = range === "1m" && day.getMonth() !== anchor.getMonth();
              return <div className={`calendar-day ${outside ? "outside" : ""} ${today ? "today" : ""}`} key={key}>
                <span className="day-number">{format(day, "d")}</span>
                {filteredEpisodes.filter((episode) => episode.date === key).map((episode) =>
                  <EpisodeChip key={episode.id} episode={episode} onSelect={setActiveEpisode} />
                )}
              </div>;
            })}
          </div>)}
        {view !== "calendar" && <EpisodeFlow view={view} group={group} programs={programs} episodes={filteredEpisodes} onSelect={setActiveEpisode} />}
        {!filteredEpisodes.length && <p className="calendar-empty-note">Nenhum episódio encontrado neste período.</p>}
      </section>
      {!programs.length && <section className="first-program-note"><div className="empty-icon"><CalendarDays size={20}/></div><div><strong>Comece criando um programa</strong><p>Defina a frequência e os blocos que estruturam as pautas dos seus episódios.</p></div><button className="button-secondary" onClick={openNewProgram}>Criar programa <ChevronRight size={15}/></button></section>}
    </main>
    {modal === "programs" && <Modal title="Programas" kicker="Produção editorial" onClose={() => setModal(null)}>
      <div className="dialog-form">
        {programs.map((program) => <button className="button-secondary" key={program.id} onClick={() => {
          setProgramToEdit(program);
          setModal("program");
        }}><span>{program.name}</span>
          {program.autoGenerate && program.bufferTarget > 0 && <small className="editorial-buffer-count">
            {readyByProgram.get(program.id) ?? 0}/{program.bufferTarget} pautas no buffer
          </small>}
          <ChevronRight size={14} />
        </button>)}
        <button className="button-primary" onClick={openNewProgram}>Criar programa</button>
      </div>
    </Modal>}
    {modal === "program" && <ProgramDialog key={programToEdit?.id ?? "new"} program={programToEdit} onClose={() => setModal(null)} onSave={onSaveProgram} busy={busy} />}
    {modal === "episode" && <EpisodeDialog programs={programs} episodes={episodes} initialProgramId={episodeProgramId} onClose={() => setModal(null)} onSave={onCreateEpisode} busy={busy} />}
    {modal === "batch" && <AlbumBatchDialog programs={programs} onClose={() => setModal(null)} onSaved={(count, firstDate) => {
      setAnchor(new Date(`${firstDate}T12:00:00`));
      setRange("1m");
      setModal(null);
      showToast(`${count} ${count === 1 ? "episódio incluído" : "episódios incluídos"} na programação.`);
      router.refresh();
    }} />}
    {activeEpisode && <EpisodeDialogPanel
      key={activeEpisode.id}
      episode={activeEpisode}
      automationEnabled={programs.find(({ id }) => id === activeEpisode.programId)?.autoGenerate ?? false}
      coverSettings={programs.find(({ id }) => id === activeEpisode.programId)?.coverSettings ?? defaultCoverSettings}
      researchFields={researchFields}
      onClose={() => setActiveEpisode(null)}
      onComplete={() => onCompleteStage(activeEpisode.id, activeEpisode.stage)}
      onDelete={() => onDeleteEpisode(activeEpisode)}
      busy={busy}
      onChange={(update) => {
        const episodeId = activeEpisode.id;
        setEpisodes((all) => all.map((episode) => episode.id === episodeId ? update(episode) : episode));
        setActiveEpisode((open) => open?.id === episodeId ? update(open) : open);
      }}
    />}
    <div className={`toast ${toast?"show":""}`} role="status">{toast}</div>
  </div>;
}

function EpisodeChip({ episode, onSelect }: { episode: EpisodeCalendarItem; onSelect: (episode: EpisodeCalendarItem) => void }) {
  return <button className={`event-chip ${stageColors[episode.stage]}`} onClick={() => onSelect(episode)}>
    <b>{episode.title}</b>
    <span>{episode.programName} · {format(new Date(`${episode.date}T12:00:00`), "dd/MM")} · {stageLabels[episode.stage]}</span>
  </button>;
}

function EpisodeFlow({ view, group, programs, episodes, onSelect }: {
  view: "board" | "list";
  group: string;
  programs: PodcastProgram[];
  episodes: EpisodeCalendarItem[];
  onSelect: (episode: EpisodeCalendarItem) => void;
}) {
  const groups = group === "program"
    ? programs.map((program) => ({ id: program.id, label: program.name, episodes: episodes.filter((episode) => episode.programId === program.id) }))
    : view === "board" || group === "stage"
      ? stageOrder.map((stage) => ({ id: stage, label: stageLabels[stage], episodes: episodes.filter((episode) => episode.stage === stage) }))
      : [{ id: "all", label: "", episodes }];
  return <div className={view === "board" ? "episode-board" : "episode-list"}>
    {groups.map((column) => <section key={column.id}>
      {column.label && <h3>{column.label} <span>{column.episodes.length}</span></h3>}
      {column.episodes.map((episode) => <EpisodeChip key={episode.id} episode={episode} onSelect={onSelect} />)}
    </section>)}
  </div>;
}

function ProgramDialog({program,onClose,onSave,busy}:{program?:PodcastProgram;onClose:()=>void;onSave:(input:CreateProgramInput)=>void;busy:boolean}) {
  const [name,setName]=useState(program?.name ?? "");
  const [startDate,setStartDate]=useState(program?.startDate ?? format(new Date(),"yyyy-MM-dd"));
  const [weekdays,setWeekdays]=useState<number[]>(program?.weekdays ?? [1,3]);
  const [intro,setIntro]=useState(program?.intro ?? "");
  const [outro,setOutro]=useState(program?.outro ?? "");
  const [autoGenerate, setAutoGenerate] = useState(program?.autoGenerate ?? defaultEditorialSettings.autoGenerate);
  const [bufferTarget, setBufferTarget] = useState(String(program?.bufferTarget ?? defaultEditorialSettings.bufferTarget));
  const [coverSettings, setCoverSettings] = useState(program?.coverSettings ?? defaultCoverSettings);
  const [blocks,setBlocks]=useState<{title:string;prompt:string}[]>(program?.blocks ?? []);
  const [error,setError]=useState("");
  const names=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
  function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!weekdays.length){setError("Escolha pelo menos um dia da semana.");return}
    if(blocks.some((block)=>Boolean(block.title.trim())!==Boolean(block.prompt.trim()))){setError("Preencha o título e o prompt de cada bloco.");return}
    onSave({name,startDate,weekdays,intro,outro,autoGenerate,bufferTarget:Number(bufferTarget),
      coverSettings: { ...coverSettings, logoUrl: coverSettings.logoUrl.trim() },
      blocks:blocks.filter((block)=>block.title.trim()&&block.prompt.trim())});
  }
  return <Modal title={program ? "Editar programa" : "Novo programa"} kicker="Configuração do programa" onClose={onClose}><form className="dialog-form" onSubmit={submit}>
    <label>Nome do programa<input value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Som de Fundo" required maxLength={100}/></label>
    <label>Início da programação<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} required/></label>
    <fieldset><legend>Frequência semanal</legend><div className="day-picker">{names.map((day,index)=><label key={day} className={weekdays.includes(index)?"picked":""}><input type="checkbox" checked={weekdays.includes(index)} onChange={()=>setWeekdays(weekdays.includes(index)?weekdays.filter(item=>item!==index):[...weekdays,index])}/>{day}</label>)}</div></fieldset>
    <fieldset className="program-automation">
      <legend>Produção automática</legend>
      <label className="program-automation-toggle"><input type="checkbox" role="switch" checked={autoGenerate}
        onChange={(event) => setAutoGenerate(event.target.checked)} /> Gerar pesquisa, pauta e descrição</label>
      <label>Pautas prontas no buffer
        <input type="number" min={0} step={1} value={bufferTarget} disabled={!autoGenerate} required
          onChange={(event) => setBufferTarget(event.target.value)} aria-describedby="buffer-target-help" />
      </label>
      <p className="dialog-hint" id="buffer-target-help">A fila repõe as pautas conforme você conclui as gravações. Use 0 para processar toda a fila.</p>
    </fieldset>
    <details className="program-cover-settings">
      <summary>Padrão da capa</summary>
      <div className="form-grid">
        <label>Rótulo da capa<input value={coverSettings.coverLabel} maxLength={40} placeholder="Ex.: RESENHA"
          onChange={(event) => setCoverSettings((current) => ({ ...current, coverLabel: event.target.value }))} /></label>
        <label>Cor de destaque<select value={coverSettings.coverColor} onChange={(event) => {
          const color = coverColors.find(([value]) => value === event.target.value)?.[0];
          if (color) setCoverSettings((current) => ({ ...current, coverColor: color }));
        }}>
          {coverColors.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      <label>Texto na arte<select value={coverSettings.coverMode}
        onChange={(event) => setCoverSettings((current) => ({ ...current, coverMode: event.target.value === "clean" ? "clean" : "overlay" }))}>
        <option value="overlay">Com banda, álbum ou manchete</option>
        <option value="clean">Só imagem, logo e data</option>
      </select></label>
      <label>Logo do programa (URL)<input type="url" maxLength={2000} value={coverSettings.logoUrl} placeholder="Logo Heavynauta por padrão"
        onChange={(event) => setCoverSettings((current) => ({ ...current, logoUrl: event.target.value }))} /></label>
      <label>Consulta no Google Imagens<input value={coverSettings.imageSearchQuery} maxLength={500}
        placeholder="Ex.: foto promocional de {banda} {album}"
        onChange={(event) => setCoverSettings((current) => ({ ...current, imageSearchQuery: event.target.value }))} /></label>
    </details>
    <label>Segway de abertura<textarea value={intro} onChange={e=>setIntro(e.target.value)} rows={3} placeholder="Texto que abre cada pauta…"/></label>
    <label>Segway de encerramento<textarea value={outro} onChange={e=>setOutro(e.target.value)} rows={3} placeholder="Texto que encerra cada pauta…"/></label>
    <div className="blocks-heading"><strong>Blocos da pauta</strong><button type="button" className="button-secondary" disabled={blocks.length>=30} onClick={()=>setBlocks([...blocks,{title:"",prompt:""}])}>＋ Adicionar bloco</button></div>
    {blocks.map((block,index)=><fieldset className="program-block" key={index}><legend>Bloco {String(index+1).padStart(2,"0")}</legend><label>Nome do bloco<input value={block.title} onChange={event=>setBlocks(blocks.map((item,itemIndex)=>itemIndex===index?{...item,title:event.target.value}:item))} placeholder="Ex.: Contexto da notícia" maxLength={100}/></label><label>Prompt<textarea value={block.prompt} onChange={event=>setBlocks(blocks.map((item,itemIndex)=>itemIndex===index?{...item,prompt:event.target.value}:item))} rows={3} placeholder="Instrução para este bloco…" maxLength={5000}/></label><button type="button" className="quiet-button" onClick={()=>setBlocks(blocks.filter((_,itemIndex)=>itemIndex!==index))}>Remover bloco</button></fieldset>)}
    {error&&<p className="form-error">{error}</p>}<div className="dialog-actions"><button type="button" className="button-secondary" onClick={onClose}>Cancelar</button><button className="button-primary" disabled={busy}>{program ? "Salvar alterações" : "Salvar e criar episódio"}</button></div></form></Modal>;
}

function EpisodeDialog({ programs, episodes, initialProgramId, onClose, onSave, busy }: {
  programs: PodcastProgram[];
  episodes: EpisodeCalendarItem[];
  initialProgramId?: string;
  onClose: () => void;
  onSave: (input: CreateEpisodeInput) => void;
  busy: boolean;
}) {
  const [programId, setProgramId] = useState(() => programs.find((program) => program.id === initialProgramId)?.id ?? programs[0]?.id ?? "");
  const [topicType, setTopicType] = useState<"album" | "news">("album");
  const [albumTopic, setAlbumTopic] = useState("");
  const [news, setNews] = useState("");
  const [newsUrl, setNewsUrl] = useState("");
  const [albumError, setAlbumError] = useState("");
  const program = programs.find((item) => item.id === programId);
  const occupied = new Set(episodes.filter((episode) => episode.programId === programId).map((episode) => episode.date));
  const [productionDate] = program ? getProductionDates(program, format(new Date(), "yyyy-MM-dd"), occupied, 1) : [];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!productionDate || busy) return;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (topicType === "news") {
      onSave({ programId, topicType, band: "", album: "", news, newsUrl, timeZone });
      return;
    }
    const topic = albumTopic.trim();
    const separator = topic.match(/\s+[-–—]|[-–—]\s+/u) ?? topic.match(/[-–—]/u);
    const index = separator?.index ?? -1;
    const band = index >= 0 ? topic.slice(0, index).trim() : "";
    const album = separator ? topic.slice(index + separator[0].length).trim() : "";
    if (!band || !album || band.length > 200 || album.length > 200) {
      setAlbumError("Informe a banda e o álbum separados por hífen, com até 200 caracteres de cada lado.");
      return;
    }
    onSave({ programId, topicType, band, album, news: "", newsUrl: "", timeZone });
  }

  return <Modal title="Adicionar episódio" kicker="Novo episódio" onClose={onClose}>
    <form className="dialog-form" onSubmit={submit}>
      <label>Programa<select value={programId} onChange={(event) => setProgramId(event.target.value)} disabled={busy} required>
        {programs.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <fieldset disabled={busy}>
        <legend>Tema do episódio</legend>
        <div className="topic-toggle">
          <button type="button" className={topicType === "album" ? "selected" : ""} aria-pressed={topicType === "album"} onClick={() => setTopicType("album")}>Banda e álbum</button>
          <button type="button" className={topicType === "news" ? "selected" : ""} aria-pressed={topicType === "news"} onClick={() => setTopicType("news")}>Notícia</button>
        </div>
      </fieldset>
      {topicType === "album" ? <>
        <label>Banda e álbum
          <input value={albumTopic} onChange={(event) => { setAlbumTopic(event.target.value); setAlbumError(""); }}
            placeholder="Ex.: Týr - Týr" maxLength={420} disabled={busy} required
            aria-invalid={Boolean(albumError)} aria-describedby={albumError ? "album-topic-error" : undefined} />
        </label>
        {albumError && <p className="form-error" role="alert" id="album-topic-error">{albumError}</p>}
        <div className="episode-source-links">
          <a className="button-secondary" href="https://metalstorm.net/events/new_releases.php?invisible=1" target="_blank" rel="noreferrer">Lançamentos no Metal Storm ↗</a>
        </div>
      </> : <>
        <label>Assunto da notícia<input value={news} onChange={(event) => setNews(event.target.value)} disabled={busy} required placeholder="Assunto central do episódio" /></label>
        <label>Link da notícia · opcional<input type="url" value={newsUrl} onChange={(event) => setNewsUrl(event.target.value)} disabled={busy} placeholder="https://…" /></label>
        <div className="episode-source-links">
          <a className="button-secondary" href="https://whiplash.net/" target="_blank" rel="noreferrer">Whiplash ↗</a>
          <a className="button-secondary" href="https://blabbermouth.net/" target="_blank" rel="noreferrer">Blabbermouth ↗</a>
        </div>
      </>}
      <label>Data de produção<input type="date" value={productionDate ?? ""} readOnly aria-describedby="production-date-hint" /></label>
      <p className="dialog-hint" id="production-date-hint">
        {productionDate ? "Próxima data livre na frequência do programa." : "Este programa não tem uma próxima data disponível."}
      </p>
      <div className="dialog-actions">
        <button type="button" className="button-secondary" onClick={onClose}>Cancelar</button>
        <button className="button-primary" disabled={busy || !productionDate}>Adicionar ao calendário</button>
      </div>
    </form>
  </Modal>;
}

function AlbumBatchDialog({ programs, onClose, onSaved }: {
  programs: PodcastProgram[];
  onClose: () => void;
  onSaved: (count: number, firstDate: string) => void;
}) {
  const [programId, setProgramId] = useState(programs[0]?.id ?? "");
  const [date, setDate] = useState(() => suggestProductionDate(programs[0]));
  const [rows, setRows] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function save(event: React.FormEvent) {
    event.preventDefault();
    const albums: { band: string; album: string; coverUrl?: string }[] = [];
    const lines = rows.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    for (const [index, line] of lines.entries()) {
      const [band, album, coverUrl, ...extra] = line.split(/[\t|]/).map((part) => part.trim());
      if (!band || !album || extra.length) {
        setError(`Revise a linha ${index + 1}. Informe banda, álbum e, se houver, link da capa.`);
        return;
      }
      albums.push({ band, album, coverUrl });
    }
    startTransition(async () => {
      setError("");
      try {
        const result = await createAlbumBatch({ programId, startDate: date, albums });
        if (!result.ok || !result.data) {
          setError(result.ok ? "O Audia não retornou o agendamento." : result.error);
          return;
        }
        onSaved(result.data.count, result.data.firstDate);
      } catch {
        setError("Não foi possível agendar os álbuns. Tente novamente.");
      }
    });
  }

  return <Modal title="Adicionar álbuns em lote" kicker="Produção editorial" onClose={() => { if (!pending) onClose(); }}>
    <form className="dialog-form" onSubmit={save}>
      <label>Programa<select value={programId} disabled={pending} onChange={(event) => {
        setProgramId(event.target.value);
        setDate(suggestProductionDate(programs.find((program) => program.id === event.target.value)));
      }} required>
        {programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
      </select></label>
      <label>Início do agendamento<input type="date" required value={date} disabled={pending} onChange={(event) => setDate(event.target.value)} /></label>
      <label>Álbuns<textarea rows={8} required value={rows} disabled={pending} onChange={(event) => setRows(event.target.value)}
        placeholder="Banda | Álbum | Link da capa" aria-describedby="batch-format" />
      </label>
      <p id="batch-format" className="dialog-hint">Um álbum por linha. Separe banda, álbum e link opcional com uma barra vertical (|) ou cole três colunas de uma planilha. O agendamento pula os dias ocupados do programa.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="button-secondary" onClick={onClose} disabled={pending}>Cancelar</button>
        <button className="button-primary" disabled={pending}>Agendar álbuns</button>
      </div>
    </form>
  </Modal>;
}

function EpisodeDialogPanel({ episode, automationEnabled, coverSettings, researchFields, onClose, onComplete, onDelete, busy, onChange }: {
  episode: EpisodeCalendarItem;
  automationEnabled: boolean;
  coverSettings: CoverSettings;
  researchFields: ResearchSettings["fields"];
  onClose: () => void;
  onComplete: () => void;
  onDelete: () => void;
  busy: boolean;
  onChange: (update: (current: EpisodeCalendarItem) => EpisodeCalendarItem) => void;
}) {
  const [tab, setTab] = useState("overview");
  const [overviewField, setOverviewField] = useState<"description" | "mentioned">("description");
  const [retryMessage, setRetryMessage] = useState("");
  const [retrying, startRetry] = useTransition();
  const router = useRouter();
  const job = episode.editorialJob;
  const stageIndex = stageOrder.indexOf(episode.stage);
  const currentStage = stageOrder[stageIndex] ?? "done";
  const tabs = [
    ["overview", "Visão geral"],
    ["images", "Imagens"],
    ["research", "Pesquisa e insumos"],
    ["editorial", "Editorial e pauta"],
    ["audio", "Áudio"],
    ["publication", "Publicação"],
  ];
  function editText(field: EditorialField, text: string) {
    onChange((current) => ({ ...current, [field]: text }));
  }
  function addAsset(asset: EpisodeCalendarItem["assets"][number]) {
    onChange((current) => current.assets.some((item) => item.id === asset.id)
      ? current
      : { ...current, assets: [...current.assets, asset] });
  }
  function retry() {
    startRetry(async () => {
      setRetryMessage("");
      try {
        const result = await retryEditorialJob(episode.id);
        if (!result.ok) setRetryMessage(result.error);
        else router.refresh();
      } catch {
        setRetryMessage("Não foi possível retomar a etapa.");
      }
    });
  }

  return <Modal title={episode.title} kicker={`${episode.programName} · Episódio ${String(episode.number).padStart(2, "0")}`} onClose={onClose} wide>
    <div className="detail-layout">
      <nav className="detail-nav" aria-label="Seções do episódio">
        {tabs.map(([id, label]) => <button key={id} aria-pressed={tab === id} className={tab === id ? "selected" : ""} onClick={() => setTab(id)}>
          {label}<ChevronRight size={14} />
        </button>)}
      </nav>
      <div className="detail-content">
        {job && <section className="editorial-job-status" aria-label="Produção automática">
          <strong>{job.status === "ready" ? "Pesquisa, pauta e descrição disponíveis"
            : `${editorialStepLabels[job.step]} · ${job.status === "running" ? "em andamento"
              : job.status === "failed" ? "falhou" : automationEnabled ? "na fila" : "fila pausada"}`}</strong>
          {job.error && <p className="dialog-hint">{job.error}</p>}
          {job.status === "failed" && automationEnabled && <button type="button" className="button-secondary" disabled={retrying} onClick={retry}>Retomar etapa</button>}
          {retryMessage && <p className="form-error" role="alert">{retryMessage}</p>}
        </section>}
        {tab === "overview" && <>
          <p className="eyebrow">Ciclo de produção</p>
          <div className="stage-ruler">
            {stageOrder.slice(0, 4).map((stage, index) => {
              const history = episode.history.find((item) => item.stage === stage);
              const completed = Boolean(history?.completedAt) || index < stageIndex;
              return <div key={stage} className={`ruler-step ${completed ? "complete" : ""} ${index === stageIndex ? "current" : ""}`}>
                <span>{completed ? "✓" : String(index + 1).padStart(2, "0")}</span>
                <b>{stageLabels[stage]}</b>
                <small>{history?.completedAt ? format(new Date(history.completedAt), "dd/MM/yyyy") : index === stageIndex ? "Em andamento" : "A iniciar"}</small>
              </div>;
            })}
          </div>
          <div className="detail-summary">
            <div><small>Data de produção</small><b>{format(new Date(`${episode.date}T12:00:00`), "d 'de' MMMM 'de' yyyy", { locale: ptBR })}</b></div>
            <div><small>Etapa atual</small><b>{stageLabels[currentStage]}</b></div>
            <div className="wide-summary">
              <small>Tema</small><b>{episode.topic}</b>
              {episode.newsUrl && <a href={episode.newsUrl} target="_blank" rel="noreferrer">Abrir notícia de referência ↗</a>}
            </div>
          </div>
          <div className="overview-actions">
            {stageIndex < 4 && <button type="button" className="button-primary" onClick={onComplete} disabled={busy}>Concluir {stageLabels[currentStage]}</button>}
            <button type="button" className="button-secondary episode-delete" onClick={onDelete} disabled={busy}>
              <Trash2 size={15} aria-hidden="true" /> Excluir episódio
            </button>
          </div>
          <EpisodeDetailsForm episode={episode} onSaved={(patch) => onChange((current) => ({ ...current, ...patch }))} />
          <div className="episode-editor">
            <div className="topic-toggle">
              <button type="button" className={overviewField === "description" ? "selected" : ""} aria-pressed={overviewField === "description"} onClick={() => setOverviewField("description")}>Descrição</button>
              <button type="button" className={overviewField === "mentioned" ? "selected" : ""} aria-pressed={overviewField === "mentioned"} onClick={() => setOverviewField("mentioned")}>Mencionados no episódio</button>
            </div>
            <div hidden={overviewField !== "description"}><EpisodeTextEditor episode={episode} field="description" onChange={editText} /></div>
            <div hidden={overviewField !== "mentioned"}><EpisodeTextEditor episode={episode} field="mentioned" onChange={editText} /></div>
          </div>
        </>}
        {tab === "images" && <EpisodeImagesPanel episode={episode} settings={coverSettings}
          onAssetsChanged={(update) => onChange((current) => ({ ...current, assets: update(current.assets) }))} />}
        {tab === "editorial" && <EpisodeTextEditor episode={episode} field="pauta" onChange={editText} />}
        <div hidden={tab !== "research"}>
          <EpisodeResearchPanel episode={episode} fields={researchFields} onSave={(research) => onChange((current) => ({ ...current, research }))} />
        </div>
        <div hidden={tab !== "audio"}>
          <AudioUploadPanel episode={episode} onAssetUploaded={addAsset} />
          <EpisodeRecorder episodeId={episode.id} onSave={addAsset} />
        </div>
        {tab === "publication" && <EpisodePublications episode={episode} onChange={(platform, url) => {
          onChange((current) => ({ ...current, publications: { ...current.publications, [platform]: url } }));
        }} />}
      </div>
    </div>
  </Modal>;
}

function AudioUploadPanel({ episode, onAssetUploaded }: {
  episode: EpisodeCalendarItem;
  onAssetUploaded: (asset: EpisodeCalendarItem["assets"][number]) => void;
}) {
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const labels = { raw_audio: "Áudio bruto", final_audio: "Áudio final" };

  async function upload(file: File, kind: string) {
    setBusy(true);
    setProgress("Preparando envio…");
    setMessage("");
    try {
      const saved = await uploadEpisodeAsset(episode.id, file, kind, setProgress);
      onAssetUploaded({ id: saved.id, kind: saved.kind, altText: saved.fileName });
      setMessage("Arquivo enviado e associado ao episódio.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "O envio falhou.");
    } finally {
      setProgress("");
      setBusy(false);
    }
  }

  return <div className="asset-upload-panel">
    {Object.entries(labels).map(([kind, label]) => {
      const assets = episode.assets.filter((asset) => asset.kind === kind && !asset.publicUrl);
      return <div key={kind}>
        <label className="asset-input">
          <span><b>{label}</b><small>{assets.length} arquivo(s) salvo(s)</small></span>
          <input type="file" accept="audio/*,.mp3,.wav"
            disabled={busy} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void upload(file, kind);
            }} />
        </label>
        {assets.length > 0 && <ul className="episode-file-list">
          {assets.map((asset) => <li key={asset.id}>
            <span>{asset.altText}</span>
            <a className="button-secondary" href={`/api/storage/download?assetId=${asset.id}&redirect=1`}
              aria-label={`Baixar ${asset.altText}`}>Baixar</a>
          </li>)}
        </ul>}
      </div>;
    })}
    {(progress || message) && <p className="dialog-hint" role="status">{progress || message}</p>}
  </div>;
}

function MiniMonth({date,episodes,onSelect}:{date:Date;episodes:EpisodeCalendarItem[];onSelect:(date:Date)=>void}) {
  const first=startOfWeek(startOfMonth(date),{weekStartsOn:0});const days=Array.from({length:42},(_,i)=>addDays(first,i));return <div className="mini-month"><button onClick={()=>onSelect(date)}>{format(date,"LLLL yyyy",{locale:ptBR})}</button><div>{weekdayLabels.map(day=><span key={day}>{day.slice(0,1)}</span>)}{days.map((day,index)=>{const has=episodes.some(ep=>ep.date===format(day,"yyyy-MM-dd"));return <i key={index} className={`${day.getMonth()===date.getMonth()?"":"faded"} ${has?"has-episode":""}`} onClick={()=>has&&onSelect(day)}>{format(day,"d")}</i>})}</div></div>;
}

function Modal({title,kicker,onClose,children,wide=false}:{title:string;kicker:string;onClose:()=>void;children:React.ReactNode;wide?:boolean}) {
  return <div className="dialog-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}><section className={`dialog ${wide?"dialog-wide":""}`} role="dialog" aria-modal="true" aria-label={title}><header className="dialog-head"><div><span className="eyebrow">{kicker}</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={18}/></button></header>{children}</section></div>;
}
