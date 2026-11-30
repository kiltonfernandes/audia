"use client";

import { useState, useTransition } from "react";
import { generateEpisodeResearch } from "@/features/episodes/ai-actions";
import { saveEpisodeResearch } from "@/features/episodes/editorial-actions";
import type { EpisodeCalendarItem, EpisodeResearchDraft } from "./types";

const fields = [
  ["editorialDirection", "Direção editorial", 10_000],
  ["researchNotes", "Notas da pesquisa", 20_000],
  ["sources", "Fontes e insumos", 20_000],
  ["factSheet", "Ficha técnica", 10_000],
] as const;

export function EpisodeResearchPanel({ episode, onSave }: {
  episode: EpisodeCalendarItem;
  onSave: (research: EpisodeResearchDraft) => void;
}) {
  const [draft, setDraft] = useState(episode.research);
  const [message, setMessage] = useState("");
  const [generated, setGenerated] = useState<{ content: string; sources: string[] } | null>(null);
  const [pending, startTransition] = useTransition();
  const search = draft.searchQuery.trim() || episode.topic;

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
        setDraft(result.data);
        onSave(result.data);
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
        const result = await generateEpisodeResearch({ episodeId: episode.id, query: draft.searchQuery });
        if (!result.ok || !result.data) {
          setMessage(result.ok ? "O modelo retornou a pesquisa vazia." : result.error);
          return;
        }
        setGenerated(result.data);
      } catch {
        setMessage("Não foi possível consultar a fila de pesquisa.");
      }
    });
  }

  function addToNotes() {
    if (!generated) return;
    const researchNotes = [draft.researchNotes, generated.content].filter(Boolean).join("\n\n");
    const newSources = generated.sources.filter((source) => !draft.sources.split(/\r?\n/).map((line) => line.trim()).includes(source));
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
    <label>Consulta de pesquisa
      <input value={draft.searchQuery} placeholder={episode.topic} maxLength={500} disabled={pending}
        onChange={(event) => setDraft((current) => ({ ...current, searchQuery: event.target.value }))} />
    </label>
    {search && <div className="editor-toolbar">
      <a className="button-secondary" href={`https://www.google.com/search?q=${encodeURIComponent(search)}`} target="_blank" rel="noreferrer">Pesquisar no Google ↗</a>
      <button className="button-secondary" type="button" onClick={research} disabled={pending}>Pesquisar com IA</button>
    </div>}
    {generated && <section className="editor-preview" aria-label="Resultado da pesquisa com IA">
      <p className="research-result-text">{generated.content}</p>
      {generated.sources.length > 0 && <ul>
        {generated.sources.map((source) => <li key={source}><a href={source} target="_blank" rel="noreferrer">{new URL(source).hostname} ↗</a></li>)}
      </ul>}
      <button type="button" className="button-secondary" disabled={pending} onClick={addToNotes}>Adicionar às notas</button>
    </section>}
    {fields.map(([key, label, limit]) => <label key={key}>{label}
      <textarea value={draft[key]} maxLength={limit} rows={4} disabled={pending}
        onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} />
    </label>)}
    <div className="editor-toolbar">
      <button className="button-primary" disabled={pending}>Salvar pesquisa</button>
      <span className="dialog-hint" role="status">{message}</span>
    </div>
  </form>;
}
