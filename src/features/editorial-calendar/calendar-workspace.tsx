"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, addMonths, endOfMonth, format, getDay, isSameDay, startOfMonth, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Moon, Plus, Search, Settings2, Sun, X } from "lucide-react";
import { createEpisode, completeCurrentStage, type CreateEpisodeInput } from "@/features/episodes/actions";
import { generateEpisodePauta } from "@/features/episodes/ai-actions";
import { createProgram, type CreateProgramInput } from "@/features/programs/actions";
import type { EpisodeCalendarItem, EpisodeStage, PodcastProgram } from "./types";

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

export function CalendarWorkspace({ userName, programs: initialPrograms, episodes: initialEpisodes }: { userName: string; programs: PodcastProgram[]; episodes: EpisodeCalendarItem[] }) {
  const router = useRouter();
  const [programs, setPrograms] = useState(initialPrograms);
  const [episodes, setEpisodes] = useState(initialEpisodes);
  const [anchor, setAnchor] = useState(new Date());
  const [range, setRange] = useState("1m");
  const [filter, setFilter] = useState("all");
  const [group, setGroup] = useState("none");
  const [activeEpisode, setActiveEpisode] = useState<EpisodeCalendarItem | null>(null);
  const [modal, setModal] = useState<"program" | "episode" | null>(null);
  const [theme, setTheme] = useState("contrast-light");
  const [toast, setToast] = useState("");
  const [busy, startTransition] = useTransition();

  useEffect(() => {
    const saved = window.localStorage.getItem("audia-theme");
    if (saved && ["contrast-light", "light", "dark", "contrast"].includes(saved)) startTransition(() => setTheme(saved));
  }, [startTransition]);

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

  const filteredEpisodes = episodes.filter((episode) => episode.date >= format(bounds.start, "yyyy-MM-dd") && episode.date <= format(bounds.end, "yyyy-MM-dd") && (filter === "all" || episode.stage === filter || episode.programId === filter));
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

  function onCreateProgram(input: CreateProgramInput) {
    startTransition(async () => {
      const result = await createProgram(input);
      if (!result.ok) { showToast(result.error); return; }
      setPrograms([...programs, { ...input, id: result.data?.id ?? crypto.randomUUID(), blocks: input.blocks.map((block) => ({ ...block, id: crypto.randomUUID() })) }]);
      setModal("episode");
      showToast("Programa salvo. Vamos criar o primeiro episódio.");
      router.refresh();
    });
  }

  function onCreateEpisode(input: CreateEpisodeInput) {
    startTransition(async () => {
      const result = await createEpisode(input);
      if (!result.ok) { showToast(result.error); return; }
      if (!result.data) { showToast("O episódio foi salvo, mas a resposta veio incompleta. Atualize a página."); router.refresh(); return; }
      const program = programs.find((item) => item.id === input.programId);
      if (program) {
        setEpisodes([...episodes, {
          id: result.data.id,
          programId: program.id,
          programName: program.name,
          number: result.data.number,
          title: result.data.title,
          date: input.productionDate,
          stage: "pauta",
          topicType: input.topicType,
          topic: input.topicType === "album" ? `${input.band} — ${input.album}` : `Notícia: ${input.news}`,
          newsUrl: input.newsUrl || null,
          description: "",
          pauta: "",
          history: [{ stage: "pauta", enteredAt: new Date().toISOString(), completedAt: null }],
          assets: [],
        }]);
      }
      setModal(null);
      showToast("Episódio adicionado ao calendário.");
      router.refresh();
    });
  }

  function onCompleteStage(episodeId: string) {
    startTransition(async () => {
      const result = await completeCurrentStage(episodeId);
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
    <aside className="sidebar"><Link href="/" className="brand-lockup"><span className="brand-mark">a</span><span>audia</span></Link><button className="workspace-switcher"><span className="workspace-avatar">{userName.slice(0,1).toUpperCase()}</span><span><b>{userName}</b><small>Workspace pessoal</small></span><ChevronRight size={15} /></button><p className="nav-caption">Workspace</p><nav className="main-nav"><Link className="active" href="/"><CalendarDays size={16} />Produção editorial</Link><button onClick={() => setModal("program")}><span className="nav-plus">＋</span>Programas</button></nav><div className="sidebar-bottom"><button className="theme-button" onClick={cycleTheme}><Sun size={15} /> Aparência <span>{theme === "contrast-light" ? "Contraste claro" : theme === "light" ? "Claro" : theme === "dark" ? "Escuro" : "Alto contraste"}</span>{theme === "dark" || theme === "contrast" ? <Moon size={14} /> : null}</button><Link href="/settings/integrations" className="settings-link"><Settings2 size={16} /> Configurações e integrações</Link><div className="profile-row"><span className="profile-avatar">{userName.slice(0,1).toUpperCase()}</span><span><b>{userName}</b><small>Produtor</small></span></div></div></aside>
    <main className="main-panel"><header className="topline"><div className="breadcrumb">Workspace <span>/</span> <b>Produção editorial</b></div><div className="top-actions"><button className="icon-button" title="Busca" onClick={() => showToast("A busca estará disponível em uma próxima etapa.")}><Search size={16} /></button><button className="icon-button" title="Ajuda" onClick={() => showToast("Audia · planejamento de podcast")}><CircleHelp size={16} /></button></div></header>
      <section className="page-heading"><div><p className="eyebrow">Seu estúdio, em um só lugar</p><h1>Produção editorial</h1><p>Planeje pautas, gravações, edições e publicações do seu podcast.</p></div><div className="heading-actions"><button className="button-secondary" onClick={() => setModal("program")}>＋ Programa</button><button className="button-primary" onClick={() => programs.length ? setModal("episode") : setModal("program")}><Plus size={16} />Adicionar episódio</button></div></section>
      <div className="calendar-toolbar"><div className="range-switch">{[["3d","3 dias"],["1w","1 semana"],["2w","2 semanas"],["1m","Mês"],["3m","3 meses"],["6m","6 meses"],["1y","Ano"]].map(([id,label])=><button key={id} onClick={()=>setRange(id)} className={range===id?"selected":""}>{label}</button>)}</div><div className="date-nav"><button className="button-secondary" onClick={()=>setAnchor(new Date())}>Hoje</button><button className="icon-button" aria-label="Período anterior" onClick={()=>movePeriod(-1)}><ChevronLeft size={17}/></button><button className="icon-button" aria-label="Próximo período" onClick={()=>movePeriod(1)}><ChevronRight size={17}/></button></div></div>
      <div className="calendar-tools"><div className="filter-controls"><label>Filtrar por<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos</option><optgroup label="Etapa">{stageOrder.map(stage=><option key={stage} value={stage}>{stageLabels[stage]}</option>)}</optgroup><optgroup label="Podcast">{programs.map(program=><option key={program.id} value={program.id}>{program.name}</option>)}</optgroup></select></label><label>Agrupar por<select value={group} onChange={e=>setGroup(e.target.value)}><option value="none">Sem agrupamento</option><option value="stage">Etapa</option><option value="program">Podcast</option></select></label></div><span className="result-count">{filteredEpisodes.length} episódios</span></div>
      {grouped && <div className="group-chips">{Object.entries(grouped).map(([key,count])=><span key={key}>{group==="stage"?stageLabels[key as EpisodeStage]:programs.find(p=>p.id===key)?.name} · {count}</span>)}</div>}
      <section className="calendar-card"><header className="calendar-card-head"><h2>{title}</h2><span>{format(bounds.start,"d MMM",{locale:ptBR})} – {format(bounds.end,"d MMM yyyy",{locale:ptBR})}</span></header>
        {range==="3m"||range==="6m"||range==="1y" ? <div className="mini-months">{Array.from({length:range==="3m"?3:range==="6m"?6:12},(_,index)=>addMonths(bounds.start,index)).map((date,index)=><MiniMonth key={index} date={date} episodes={episodes} onSelect={(day)=>{setAnchor(day);setRange("1m")}} />)}</div> : <><div className={`calendar-grid ${range!=="1m"?"compact-grid":""}`} style={{"--columns":range==="1m"?7:days.length} as React.CSSProperties}>{weekdayLabels.slice(0,range==="1m"?7:0).map(day=><div className="weekday" key={day}>{day}</div>)}{days.map((day,index)=>{const today=isSameDay(day,new Date()),isCurrent=range!=="1m"||day.getMonth()===anchor.getMonth(),items=filteredEpisodes.filter(episode=>episode.date===format(day,"yyyy-MM-dd"));return <div className={`calendar-day ${!isCurrent?"outside":""} ${today?"today":""}`} key={`${day.toISOString()}-${index}`}><span className="day-number">{format(day,"d")}</span>{items.map(episode=><button key={episode.id} className={`event-chip ${stageColors[episode.stage]}`} onClick={()=>setActiveEpisode(episode)}><b>{episode.title}</b><span>{episode.programName} · Ep. {String(episode.number).padStart(2,"0")}</span></button>)}</div>})}</div><div className="calendar-empty-note">{filteredEpisodes.length?`${filteredEpisodes.length} episódio(s) neste período.`:"Nenhum episódio programado neste período."}</div></>}
      </section>
      {!programs.length && <section className="first-program-note"><div className="empty-icon"><CalendarDays size={20}/></div><div><strong>Comece criando um programa</strong><p>Defina a frequência e os blocos que estruturam as pautas dos seus episódios.</p></div><button className="button-secondary" onClick={()=>setModal("program")}>Criar programa <ChevronRight size={15}/></button></section>}
    </main>
    {modal==="program"&&<ProgramDialog onClose={()=>setModal(null)} onSave={onCreateProgram} busy={busy}/>}
    {modal==="episode"&&<EpisodeDialog programs={programs} onClose={()=>setModal(null)} onSave={onCreateEpisode} busy={busy}/>}
    {activeEpisode&&<EpisodeDialogPanel episode={activeEpisode} onClose={()=>setActiveEpisode(null)} onComplete={()=>onCompleteStage(activeEpisode.id)} busy={busy} onAssetUploaded={(asset)=>setActiveEpisode({...activeEpisode,assets:[...activeEpisode.assets,asset]})} onGeneratePauta={()=>startTransition(async()=>{const result=await generateEpisodePauta(activeEpisode.id);if(!result.ok){showToast(result.error);return}if(!result.data)return;setActiveEpisode({...activeEpisode,pauta:result.data.pauta});showToast("Pauta gerada pelo OpenRouter.");router.refresh()})}/>}
    <div className={`toast ${toast?"show":""}`} role="status">{toast}</div>
  </div>;
}

function ProgramDialog({onClose,onSave,busy}:{onClose:()=>void;onSave:(input:CreateProgramInput)=>void;busy:boolean}) {
  const [name,setName]=useState("");
  const [startDate,setStartDate]=useState(format(new Date(),"yyyy-MM-dd"));
  const [weekdays,setWeekdays]=useState<number[]>([1,3]);
  const [intro,setIntro]=useState("");
  const [outro,setOutro]=useState("");
  const [blocks,setBlocks]=useState<{title:string;prompt:string}[]>([]);
  const [error,setError]=useState("");
  const names=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
  function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!weekdays.length){setError("Escolha pelo menos um dia da semana.");return}
    if(blocks.some((block)=>Boolean(block.title.trim())!==Boolean(block.prompt.trim()))){setError("Preencha o título e o prompt de cada bloco.");return}
    onSave({name,startDate,weekdays,intro,outro,blocks:blocks.filter((block)=>block.title.trim()&&block.prompt.trim())});
  }
  return <Modal title="Novo programa" kicker="Configuração do programa" onClose={onClose}><form className="dialog-form" onSubmit={submit}>
    <label>Nome do programa<input value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Som de Fundo" required maxLength={100}/></label>
    <label>Início da programação<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} required/></label>
    <fieldset><legend>Frequência semanal</legend><div className="day-picker">{names.map((day,index)=><label key={day} className={weekdays.includes(index)?"picked":""}><input type="checkbox" checked={weekdays.includes(index)} onChange={()=>setWeekdays(weekdays.includes(index)?weekdays.filter(item=>item!==index):[...weekdays,index])}/>{day}</label>)}</div></fieldset>
    <label>Segway de abertura<textarea value={intro} onChange={e=>setIntro(e.target.value)} rows={3} placeholder="Texto que abre cada pauta…"/></label>
    <label>Segway de encerramento<textarea value={outro} onChange={e=>setOutro(e.target.value)} rows={3} placeholder="Texto que encerra cada pauta…"/></label>
    <div className="blocks-heading"><strong>Blocos da pauta</strong><button type="button" className="button-secondary" disabled={blocks.length>=30} onClick={()=>setBlocks([...blocks,{title:"",prompt:""}])}>＋ Adicionar bloco</button></div>
    {blocks.map((block,index)=><fieldset className="program-block" key={index}><legend>Bloco {String(index+1).padStart(2,"0")}</legend><label>Nome do bloco<input value={block.title} onChange={event=>setBlocks(blocks.map((item,itemIndex)=>itemIndex===index?{...item,title:event.target.value}:item))} placeholder="Ex.: Contexto da notícia" maxLength={100}/></label><label>Prompt<textarea value={block.prompt} onChange={event=>setBlocks(blocks.map((item,itemIndex)=>itemIndex===index?{...item,prompt:event.target.value}:item))} rows={3} placeholder="Instrução para este bloco…" maxLength={5000}/></label><button type="button" className="quiet-button" onClick={()=>setBlocks(blocks.filter((_,itemIndex)=>itemIndex!==index))}>Remover bloco</button></fieldset>)}
    {error&&<p className="form-error">{error}</p>}<div className="dialog-actions"><button type="button" className="button-secondary" onClick={onClose}>Cancelar</button><button className="button-primary" disabled={busy}>Salvar e criar episódio</button></div></form></Modal>;
}

function EpisodeDialog({programs,onClose,onSave,busy}:{programs:PodcastProgram[];onClose:()=>void;onSave:(input:CreateEpisodeInput)=>void;busy:boolean}) {
  const [programId,setProgramId]=useState(programs[0]?.id??"");const [topicType,setTopicType]=useState<"album"|"news">("album");const [band,setBand]=useState("");const [album,setAlbum]=useState("");const [news,setNews]=useState("");const [newsUrl,setNewsUrl]=useState("");const [productionDate,setProductionDate]=useState(()=>suggestProductionDate(programs[0]));
  function submit(event:React.FormEvent<HTMLFormElement>){event.preventDefault();onSave({programId,topicType,band,album,news,newsUrl,productionDate})}
  return <Modal title="Adicionar episódio" kicker="Novo episódio" onClose={onClose}><form className="dialog-form" onSubmit={submit}><label>Programa<select value={programId} onChange={e=>{const id=e.target.value;setProgramId(id);setProductionDate(suggestProductionDate(programs.find(program=>program.id===id)))}} required>{programs.map(program=><option key={program.id} value={program.id}>{program.name}</option>)}</select></label><fieldset><legend>Tema do episódio</legend><div className="topic-toggle"><button type="button" className={topicType==="album"?"selected":""} onClick={()=>setTopicType("album")}>Banda e álbum</button><button type="button" className={topicType==="news"?"selected":""} onClick={()=>setTopicType("news")}>Notícia</button></div></fieldset>{topicType==="album"?<div className="form-grid"><label>Banda<input value={band} onChange={e=>setBand(e.target.value)} required placeholder="Nome da banda"/></label><label>Álbum<input value={album} onChange={e=>setAlbum(e.target.value)} required placeholder="Nome do álbum"/></label></div>:<><label>Assunto da notícia<input value={news} onChange={e=>setNews(e.target.value)} required placeholder="Assunto central do episódio"/></label><label>Link da notícia · opcional<input type="url" value={newsUrl} onChange={e=>setNewsUrl(e.target.value)} placeholder="https://…"/></label></>}<label>Data de produção<input type="date" value={productionDate} onChange={e=>setProductionDate(e.target.value)} required/></label><p className="dialog-hint">O título será gerado automaticamente seguindo a convenção do programa.</p><div className="dialog-actions"><button type="button" className="button-secondary" onClick={onClose}>Cancelar</button><button className="button-primary" disabled={busy}>Adicionar ao calendário</button></div></form></Modal>;
}

function EpisodeDialogPanel({episode,onClose,onComplete,busy,onGeneratePauta,onAssetUploaded}:{episode:EpisodeCalendarItem;onClose:()=>void;onComplete:()=>void;busy:boolean;onGeneratePauta:()=>void;onAssetUploaded:(asset:EpisodeCalendarItem["assets"][number])=>void}) {
  const stageIndex=stageOrder.indexOf(episode.stage);const [tab,setTab]=useState("overview");const current=stageOrder[stageIndex]??"done";
  return <Modal title={episode.title} kicker={`${episode.programName} · Episódio ${String(episode.number).padStart(2,"0")}`} onClose={onClose} wide><div className="detail-layout"><nav className="detail-nav">{[["overview","Visão geral"],["images","Imagens"],["editorial","Editorial e pauta"],["audio","Áudio"],["publication","Publicação"]].map(([id,label])=><button key={id} className={tab===id?"selected":""} onClick={()=>setTab(id)}>{label}<ChevronRight size={14}/></button>)}</nav><div className="detail-content">{tab==="overview"&&<><p className="eyebrow">Ciclo de produção</p><div className="stage-ruler">{stageOrder.slice(0,4).map((stage,index)=>{const history=episode.history.find(item=>item.stage===stage);const completed=Boolean(history?.completedAt)||index<stageIndex;return <div className={`ruler-step ${completed?"complete":""} ${index===stageIndex?"current":""}`} key={stage}><span>{completed?"✓":String(index+1).padStart(2,"0")}</span><b>{stageLabels[stage]}</b><small>{history?.completedAt?format(new Date(history.completedAt),"dd/MM/yyyy"):index===stageIndex?"Em andamento":"A iniciar"}</small></div>})}</div><div className="detail-summary"><div><small>Data de produção</small><b>{format(new Date(`${episode.date}T12:00:00`),"d 'de' MMMM 'de' yyyy",{locale:ptBR})}</b></div><div><small>Etapa atual</small><b>{stageLabels[current]}</b></div><div className="wide-summary"><small>Tema</small><b>{episode.topic}</b>{episode.newsUrl&&<a href={episode.newsUrl} target="_blank" rel="noreferrer">Abrir notícia de referência ↗</a>}</div></div>{stageIndex<4&&<button className="button-primary complete-stage" onClick={onComplete} disabled={busy}>Concluir {stageLabels[current]}</button>}</>}{tab==="images"&&<AssetUploadPanel episode={episode} kinds={["cover","description_logo","description_band","description_cover"]} onAssetUploaded={onAssetUploaded}/>}{tab==="editorial"&&<><p className="eyebrow">Editorial e pauta</p><div className="pauta-actions"><button className="button-primary" onClick={onGeneratePauta} disabled={busy}>Gerar pauta com IA</button></div><textarea className="pauta-text" value={episode.pauta} readOnly/><p className="dialog-hint">A geração usa o tema, os segways e os prompts deste programa. Notícias não são verificadas automaticamente.</p></>}{tab==="audio"&&<AssetUploadPanel episode={episode} kinds={["raw_audio","final_audio"]} onAssetUploaded={onAssetUploaded}/>}{tab==="publication"&&<div className="empty-detail"><strong>Publicação</strong><p>Os destinos e links de publicação serão configurados em uma próxima etapa.</p></div>}</div></div></Modal>;
}

function AssetUploadPanel({episode,kinds,onAssetUploaded}:{episode:EpisodeCalendarItem;kinds:string[];onAssetUploaded:(asset:EpisodeCalendarItem["assets"][number])=>void}) {
  const [progress,setProgress]=useState("");const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);
  const labels:Record<string,string>={cover:"Capa do episódio",description_logo:"Logo",description_band:"Imagem da banda",description_cover:"Capa para a descrição",raw_audio:"Áudio bruto",final_audio:"Áudio final"};
  async function upload(file:File,kind:string){setBusy(true);setMessage("");try{
    const start=await fetch("/api/storage/multipart/start",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({episodeId:episode.id,fileName:file.name,contentType:file.type|| (kind.includes("audio")?"audio/mpeg":"image/jpeg"),fileSize:file.size,kind})});
    if(!start.ok)throw new Error((await start.json()).error||"Não foi possível iniciar o upload.");const {key,uploadId,partSize,partCount}=await start.json() as {key:string;uploadId:string;partSize:number;partCount:number};const parts:{PartNumber:number;ETag:string}[]=[];
    for(let batch=1;batch<=partCount;batch+=3){const numbers=Array.from({length:Math.min(3,partCount-batch+1)},(_,i)=>batch+i);const uploaded=await Promise.all(numbers.map(async partNumber=>{const signed=await fetch("/api/storage/multipart/sign-part",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({episodeId:episode.id,key,uploadId,partNumber})});if(!signed.ok)throw new Error("Não foi possível preparar uma parte do envio.");const {url}=await signed.json() as {url:string};const from=(partNumber-1)*partSize,to=Math.min(from+partSize,file.size);setProgress(`Enviando ${Math.round(to/file.size*100)}%`);const result=await fetch(url,{method:"PUT",body:file.slice(from,to)});const etag=result.headers.get("ETag");if(!result.ok||!etag)throw new Error("O envio foi interrompido. Tente novamente.");return {PartNumber:partNumber,ETag:etag}}));parts.push(...uploaded)}
    const complete=await fetch("/api/storage/multipart/complete",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({episodeId:episode.id,key,uploadId,kind,fileName:file.name,parts})});if(!complete.ok)throw new Error((await complete.json()).error||"Não foi possível finalizar o upload.");const saved=await complete.json() as {id:string;kind:string;fileName:string};onAssetUploaded({id:saved.id,kind:saved.kind,altText:saved.fileName});setMessage("Arquivo enviado e associado ao episódio.");setProgress("");
  }catch(error){setMessage(error instanceof Error?error.message:"O envio falhou.");setProgress("")}finally{setBusy(false)}}
  return <div className="asset-upload-panel">{kinds.map(kind=><label key={kind} className="asset-input"><span><b>{labels[kind]}</b><small>{episode.assets.filter(asset=>asset.kind===kind).length} arquivo(s) salvo(s)</small></span><input type="file" accept={kind.includes("audio")?"audio/*":"image/png,image/jpeg,image/webp,image/avif"} disabled={busy} onChange={event=>{const file=event.currentTarget.files?.[0];if(file)void upload(file,kind);event.currentTarget.value=""}}/></label>)}{progress&&<p className="dialog-hint">{progress}</p>}{message&&<p className="dialog-hint">{message}</p>}</div>;
}

function MiniMonth({date,episodes,onSelect}:{date:Date;episodes:EpisodeCalendarItem[];onSelect:(date:Date)=>void}) {
  const first=startOfWeek(startOfMonth(date),{weekStartsOn:0});const days=Array.from({length:42},(_,i)=>addDays(first,i));return <div className="mini-month"><button onClick={()=>onSelect(date)}>{format(date,"LLLL yyyy",{locale:ptBR})}</button><div>{weekdayLabels.map(day=><span key={day}>{day.slice(0,1)}</span>)}{days.map((day,index)=>{const has=episodes.some(ep=>ep.date===format(day,"yyyy-MM-dd"));return <i key={index} className={`${day.getMonth()===date.getMonth()?"":"faded"} ${has?"has-episode":""}`} onClick={()=>has&&onSelect(day)}>{format(day,"d")}</i>})}</div></div>;
}

function Modal({title,kicker,onClose,children,wide=false}:{title:string;kicker:string;onClose:()=>void;children:React.ReactNode;wide?:boolean}) {
  return <div className="dialog-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}><section className={`dialog ${wide?"dialog-wide":""}`} role="dialog" aria-modal="true" aria-label={title}><header className="dialog-head"><div><span className="eyebrow">{kicker}</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={18}/></button></header>{children}</section></div>;
}
