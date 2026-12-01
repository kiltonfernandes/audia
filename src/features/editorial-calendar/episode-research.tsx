"use client";

import { useState, useTransition } from "react";
import { saveEpisodeResearch } from "@/features/episodes/editorial-actions";
import { enabledResearchInputs, researchFields, type ResearchSettings } from "@/features/episodes/research-settings";
import { useOpenRouterProgress } from "@/features/integrations/openrouter-progress";
import type { EpisodeCalendarItem, EpisodeResearchDraft } from "./types";

export function EpisodeResearchPanel({ episode, fields, onSave }: {
  episode: EpisodeCalendarItem;
  fields: ResearchSettings["fields"];
  onSave: (research: EpisodeResearchDraft, titlePatch?: Pick<EpisodeCalendarItem, "title" | "pauta">) => void;
}) {
  const [draft, setDraft] = useState(episode.research);
  const [lastSaved, setLastSaved] = useState(episode.research);
  const [message, setMessage] = useState("");
  const [generated, setGenerated] = useState<{ content: string; sources: string[] } | null>(null);
  const [pending, startTransition] = useTransition();
  const runAi = useOpenRouterProgress();
  if (lastSaved.revision !== episode.research.revision) {
    setLastSaved(episode.research);
    if (draft === lastSaved) setDraft(episode.research);
  }
  const search = (fields.searchQuery && draft.searchQuery.trim()) || episode.topic;
  const canAddNotes = fields.researchNotes;
  const canAddSources = fields.sources && !!generated?.sources.length;

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      setMessage("");
      try {
        const result = await saveEpisodeResearch({ ...draft, episodeId: episode.id });
        if (!result.ok || !result.data) {
          setMessage(result.ok ? "O Audia não retornou a pesquisa." : result.error);
          return;
        }
        const { titlePatch, ...research } = result.data;
        setDraft(research);
        onSave(research, titlePatch);
        setMessage("Pesquisa salva. Os insumos serão usados na próxima geração da pauta.");
      } catch {
        setMessage("Não foi possível salvar a pesquisa.");
      }
    });
  }

  function research() {
    startTransition(async () => {
      setMessage("");
      setGenerated(null);
      try {
        const result = await runAi({
          kind: "research",
          episodeId: episode.id,
          inputs: enabledResearchInputs(fields, draft),
        });
        if (!result.ok || !result.data) {
          setMessage(result.ok ? "O modelo retornou a pesquisa vazia." : result.error);
          return;
        }
        setGenerated({ ...result.data, sources: result.data.sources ?? [] });
      } catch {
        setMessage("Não foi possível consultar a fila de pesquisa.");
      }
    });
  }

  function addToNotes() {
    if (!generated) return;
    const researchNotes = canAddNotes ? [draft.researchNotes, generated.content].filter(Boolean).join("\n\n") : draft.researchNotes;
    const newSources = canAddSources
      ? generated.sources.filter((source) => !draft.sources.split(/\r?\n/).map((line) => line.trim()).includes(source))
      : [];
    const sources = [draft.sources, ...newSources].filter(Boolean).join("\n");
    if (researchNotes.length > 20_000 || sources.length > 20_000) {
      setMessage("As notas ou fontes já estão perto do limite. Copie os trechos que deseja aproveitar.");
      return;
    }
    setDraft({ ...draft, researchNotes, sources });
    setGenerated(null);
    setMessage("Resultado adicionado. Salve a pesquisa para usar na pauta.");
  }

  return <form className="dialog-form episode-editor" onSubmit={save}>
    <h3>Pesquisa e insumos</h3>
    {fields.searchQuery && <label>Consulta de pesquisa
      <input value={draft.searchQuery} placeholder={episode.topic} maxLength={500} disabled={pending}
        onChange={(event) => setDraft((current) => ({ ...current, searchQuery: event.target.value }))} />
    </label>}
    <div className="editor-toolbar">
      {search && <a className="button-secondary" href={`https://www.google.com/search?q=${encodeURIComponent(search)}`} target="_blank" rel="noreferrer">Pesquisar no Google ↗</a>}
      <button className="button-secondary" type="button" onClick={research} disabled={pending}>Pesquisar com IA</button>
    </div>
    {generated && <section className="editor-preview" aria-label="Resultado da pesquisa com IA">
      <p className="research-result-text">{generated.content}</p>
      {generated.sources.length > 0 && <ul>
        {generated.sources.map((source) => <li key={source}><a href={source} target="_blank" rel="noreferrer">{new URL(source).hostname} ↗</a></li>)}
      </ul>}
      {(canAddNotes || canAddSources) && <button type="button" className="button-secondary" disabled={pending} onClick={addToNotes}>
        {canAddNotes ? "Adicionar às notas" : "Adicionar às fontes"}
      </button>}
    </section>}
    {researchFields.filter(([key]) => key !== "searchQuery" && fields[key]).map(([key, label, limit]) => <label key={key}>{label}
      <textarea value={draft[key]} maxLength={limit} rows={4} disabled={pending}
        onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} />
    </label>)}
    <div className="editor-toolbar">
      {Object.values(fields).some(Boolean) && <button className="button-primary" disabled={pending}>Salvar pesquisa</button>}
      <span className="dialog-hint" role="status">{message}</span>
    </div>
  </form>;
}
