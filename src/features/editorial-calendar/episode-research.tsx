"use client";

import { useState, useTransition } from "react";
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

  return <form className="dialog-form episode-editor" onSubmit={save}>
    <h3>Pesquisa e insumos</h3>
    <label>Consulta de pesquisa
      <input value={draft.searchQuery} placeholder={episode.topic} maxLength={500} disabled={pending}
        onChange={(event) => setDraft((current) => ({ ...current, searchQuery: event.target.value }))} />
    </label>
    {search && <div className="editor-toolbar">
      <a className="button-secondary" href={`https://www.google.com/search?q=${encodeURIComponent(search)}`} target="_blank" rel="noreferrer">Pesquisar no Google ↗</a>
    </div>}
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
