"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { saveEditorialText, saveEpisodeImageLink, saveEpisodePublication, type EditorialField } from "@/features/episodes/editorial-actions";
import { useOpenRouterProgress } from "@/features/integrations/openrouter-progress";
import { updateEpisodeDetails } from "@/features/episodes/actions";
import type { EpisodeCalendarItem } from "./types";

const labels: Record<EditorialField, string> = {
  description: "Descrição do episódio",
  mentioned: "Mencionados no episódio",
  pauta: "Pauta",
};

function editorialHtml(text: string) {
  return DOMPurify.sanitize(marked.parse(text, { async: false }), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["form", "input", "button", "iframe", "style"],
    FORBID_ATTR: ["style", "srcset"],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
  });
}

function descriptionHtml(text: string, episode: EpisodeCalendarItem) {
  const document = new DOMParser().parseFromString(editorialHtml(text), "text/html");
  const body = document.body;
  const headings = Array.from(body.querySelectorAll("h1,h2,h3,h4,h5,h6"));
  const heading = (pattern: RegExp) => headings.find((item) => pattern.test(item.textContent ?? ""));

  function image(kind: string, label: string) {
    const url = episode.assets.find((asset) => asset.kind === kind && asset.publicUrl)?.publicUrl;
    if (!url || !/^https?:\/\//i.test(url)) return null;
    const paragraph = document.createElement("p");
    const img = document.createElement("img");
    img.src = url;
    img.alt = label;
    paragraph.append(img);
    return paragraph;
  }

  const logo = image("description_logo", "Logo");
  const firstParagraph = body.querySelector("p");
  if (logo && firstParagraph) firstParagraph.after(logo);
  else if (logo) body.prepend(logo);
  const band = image("description_band", "Imagem da banda");
  const episodeHeading = heading(/^\s*neste epis[óo]dio\s*$/i);
  if (band && episodeHeading) episodeHeading.before(band);
  else if (band) body.append(band);

  if (episode.mentioned.trim()) {
    const section = document.createElement("section");
    section.innerHTML = `<h2>Mencionados no episódio</h2>${editorialHtml(episode.mentioned)}`;
    const credits = heading(/^\s*aqui é heavynauta/i);
    if (credits) credits.before(section);
    else body.append(section);
  }
  const cover = image("description_cover", "Capa do episódio");
  if (cover) body.append(cover);
  return body.innerHTML;
}

export function EpisodeTextEditor({ episode, field, onChange }: {
  episode: EpisodeCalendarItem;
  field: EditorialField;
  onChange: (field: EditorialField, content: string) => void;
}) {
  const [text, setText] = useState(episode[field]);
  const [lastSaved, setLastSaved] = useState(episode[field]);
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const runAi = useOpenRouterProgress();
  if (lastSaved !== episode[field]) {
    setLastSaved(episode[field]);
    if (text === lastSaved) setText(episode[field]);
  }
  const hasChanges = text !== episode[field];
  const html = preview ? editorialHtml(text) : "";

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      setMessage("");
      try {
        const result = await saveEditorialText({ episodeId: episode.id, field, content: text, previous: episode[field] });
        if (!result.ok) { setMessage(result.error); return; }
        onChange(field, text);
        setMessage("Salvo.");
      } catch {
        setMessage("O Audia não conseguiu salvar. Tente outra vez.");
      }
    });
  }

  function generateDraft() {
    startTransition(async () => {
      setMessage("");
      try {
        const result = await runAi({ kind: field, episodeId: episode.id });
        if (!result.ok || !result.data) {
          setMessage(result.ok ? "A geração voltou vazia." : result.error);
          return;
        }
        setText(result.data.content);
        setPreview(false);
        setMessage("Rascunho gerado. Revise e salve.");
      } catch {
        setMessage("O Audia não conseguiu gerar o rascunho.");
      }
    });
  }

  async function copy(format: "text" | "html") {
    try {
      const source = format === "text" ? text : field === "description" ? descriptionHtml(text, episode) : editorialHtml(text);
      await navigator.clipboard.writeText(source);
      setMessage(format === "html" ? "Código HTML copiado." : "Texto copiado.");
    } catch {
      setMessage("Não foi possível acessar a área de transferência.");
    }
  }

  return <form className="dialog-form episode-editor" onSubmit={save}>
    <h3>{labels[field]}</h3>
    <div className="editor-toolbar">
      <button type="button" className="button-secondary" onClick={() => setPreview(!preview)} aria-pressed={preview}>
        {preview ? "Editar" : "Prévia"}
      </button>
      <button type="button" className="button-secondary" onClick={() => void copy("text")} disabled={!text}>Copiar texto</button>
      <button type="button" className="button-secondary" onClick={() => void copy("html")} disabled={!text}>Copiar HTML</button>
      <button type="button" className="button-secondary" onClick={generateDraft} disabled={pending || hasChanges}>
        Gerar rascunho com IA
      </button>
    </div>
    {preview
      ? <div className="editor-preview" dangerouslySetInnerHTML={{ __html: html }} />
      : <textarea className={field === "pauta" ? "pauta-text" : "editor-text"} aria-label={labels[field]} value={text} onChange={(event) => setText(event.target.value)} maxLength={100_000} disabled={pending} />}
    <div className="editor-toolbar">
      <button className="button-primary" disabled={pending || !hasChanges}>Salvar</button>
      <span className="dialog-hint" role="status">{message}</span>
    </div>
  </form>;
}

export const imageLabels = {
  cover: "Capa do episódio",
  description_logo: "Logo",
  description_band: "Imagem da banda",
  description_cover: "Capa para a descrição",
};

export function EpisodeDetailsForm({ episode, onSaved }: {
  episode: EpisodeCalendarItem;
  onSaved: (patch: Partial<EpisodeCalendarItem>) => void;
}) {
  const [type, setType] = useState(episode.topicType);
  const [date, setDate] = useState(episode.date);
  const [band, setBand] = useState(episode.band);
  const [album, setAlbum] = useState(episode.album);
  const [news, setNews] = useState(episode.news);
  const [newsUrl, setNewsUrl] = useState(episode.newsUrl ?? "");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const spotify = Boolean(episode.publications.spotify);

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      setMessage("");
      try {
        const result = await updateEpisodeDetails({ id: episode.id, topicType: type, productionDate: date, band, album, news, newsUrl });
        if (!result.ok || !result.data) { setMessage(result.ok ? "O Audia não retornou o episódio." : result.error); return; }
        onSaved({
          title: result.data.title,
          topicType: type,
          topic: type === "album" ? `${band.trim()} — ${album.trim()}` : news.trim(),
          band: type === "album" ? band.trim() : "",
          album: type === "album" ? album.trim() : "",
          news: type === "news" ? news.trim() : "",
          newsUrl: type === "news" && newsUrl.trim() ? newsUrl.trim() : null,
          date,
        });
        setMessage("Episódio atualizado.");
        router.refresh();
      } catch {
        setMessage("Não foi possível atualizar o episódio.");
      }
    });
  }

  return <details className="episode-editor audio-workspace">
    <summary>Editar tema e data</summary>
    <form className="dialog-form" onSubmit={save}>
      <label>Tipo de tema<select value={type} disabled={pending} onChange={(event) => setType(event.target.value === "news" ? "news" : "album")}>
        <option value="album">Banda e álbum</option><option value="news">Notícia</option>
      </select></label>
      {type === "album" ? <div className="form-grid">
        <label>Banda<input value={band} required maxLength={200} disabled={pending} onChange={(event) => setBand(event.target.value)} /></label>
        <label>Álbum<input value={album} required maxLength={200} disabled={pending} onChange={(event) => setAlbum(event.target.value)} /></label>
      </div> : <>
        <label>Assunto da notícia<textarea value={news} required maxLength={5000} disabled={pending} onChange={(event) => setNews(event.target.value)} /></label>
        <label>Link da notícia · opcional<input type="url" value={newsUrl} disabled={pending} onChange={(event) => setNewsUrl(event.target.value)} /></label>
      </>}
      <label>Data de produção<input required type="date" value={date} disabled={pending || spotify} onChange={(event) => setDate(event.target.value)} /></label>
      {spotify && <p className="dialog-hint">O link do Spotify protege a data de produção.</p>}
      <div className="editor-toolbar">
        <button className="button-secondary" disabled={pending}>Salvar tema e data</button>
        <span className="dialog-hint" role="status">{message}</span>
      </div>
    </form>
  </details>;
}

export function EpisodeImageLinks({ episode, onUpdate }: {
  episode: EpisodeCalendarItem;
  onUpdate: (asset: { id: string; kind: string; url: string }) => void;
}) {
  return <section className="episode-editor" aria-label="Links das imagens">
    <h3>Links das imagens</h3>
    <p className="dialog-hint">Use links públicos diretos para incluir as imagens no HTML da descrição.</p>
    {(Object.keys(imageLabels) as (keyof typeof imageLabels)[]).map((kind) => <EpisodeImageForm
      key={kind}
      episodeId={episode.id}
      kind={kind}
      savedUrl={episode.assets.find((asset) => asset.kind === kind && asset.publicUrl)?.publicUrl ?? ""}
      onUpdate={onUpdate}
    />)}
  </section>;
}

function EpisodeImageForm({ episodeId, kind, savedUrl, onUpdate }: {
  episodeId: string;
  kind: keyof typeof imageLabels;
  savedUrl: string;
  onUpdate: (asset: { id: string; kind: string; url: string }) => void;
}) {
  const [url, setUrl] = useState(savedUrl);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      setMessage("");
      try {
        const result = await saveEpisodeImageLink({ episodeId, kind, url: url.trim() });
        if (!result.ok || !result.data) {
          setMessage(result.ok ? "O Audia não retornou a imagem." : result.error);
          return;
        }
        onUpdate(result.data);
        setUrl(result.data.url);
        setMessage("Salvo.");
      } catch {
        setMessage("O Audia não conseguiu salvar o link.");
      }
    });
  }
  return <form className="dialog-form publication-form" onSubmit={save}>
    <label>{imageLabels[kind]}<input type="url" value={url} onChange={(event) => setUrl(event.target.value)} maxLength={2000} disabled={pending} placeholder="https://" /></label>
    <div className="editor-toolbar">
      <button className="button-secondary" disabled={pending || url.trim() === savedUrl}>Salvar link</button>
      {savedUrl && <a href={savedUrl} target="_blank" rel="noreferrer">Abrir imagem ↗</a>}
      <span className="dialog-hint" role="status">{message}</span>
    </div>
  </form>;
}

const platforms = [
  ["spotify", "Spotify"],
  ["anchor", "Spotify for Creators (Anchor)"],
  ["apple", "Apple Podcasts"],
  ["youtube", "YouTube"],
  ["rss", "Feed RSS"],
] as const;

export function EpisodePublications({ episode, onChange }: {
  episode: EpisodeCalendarItem;
  onChange: (platform: string, url: string) => void;
}) {
  return <section className="episode-editor" aria-label="Publicação">
    <h3>Links de publicação</h3>
    {platforms.map(([platform, label]) => <PublicationForm
      key={platform}
      episodeId={episode.id}
      platform={platform}
      label={label}
      savedUrl={episode.publications[platform] ?? ""}
      onSave={(url) => onChange(platform, url)}
    />)}
  </section>;
}

function PublicationForm({ episodeId, platform, label, savedUrl, onSave }: {
  episodeId: string;
  platform: (typeof platforms)[number][0];
  label: string;
  savedUrl: string;
  onSave: (url: string) => void;
}) {
  const [url, setUrl] = useState(savedUrl);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      setMessage("");
      try {
        const result = await saveEpisodePublication({ episodeId, platform, url: url.trim() });
        if (!result.ok) { setMessage(result.error); return; }
        setUrl(url.trim());
        onSave(url.trim());
        setMessage("Salvo.");
      } catch {
        setMessage("Não foi possível salvar o link.");
      }
    });
  }
  return <form className="dialog-form publication-form" onSubmit={save}>
    <label>{label}<input type="url" value={url} onChange={(event) => setUrl(event.target.value)} maxLength={2000} disabled={pending} placeholder="https://" /></label>
    <div className="editor-toolbar">
      <button className="button-secondary" disabled={pending || url.trim() === savedUrl}>Salvar link</button>
      {savedUrl && URL.canParse(savedUrl) && /^https?:\/\//i.test(savedUrl) && <a href={savedUrl} target="_blank" rel="noreferrer">Abrir {label} ↗</a>}
      <span className="dialog-hint" role="status">{message}</span>
    </div>
  </form>;
}
