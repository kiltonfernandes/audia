"use client";

import Image from "next/image";
import { Download, ImagePlus, Search } from "lucide-react";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { saveEpisodeImageLinks } from "@/features/episodes/editorial-actions";
import { episodeImageSearch, type CoverSettings } from "@/features/episodes/cover-settings";
import { buildEpisodeCover, episodeCoverFileName } from "./cover-art";
import { uploadEpisodeAsset } from "./episode-upload";
import type { EpisodeCalendarItem } from "./types";

const linkLabels = {
  cover: "Imagem de base da capa",
  description_logo: "Logo",
  description_band: "Banda",
  description_cover: "Capa para a descrição",
};
type Links = Record<keyof typeof linkLabels, string>;
type Assets = EpisodeCalendarItem["assets"];
const descriptionFields = ["description_logo", "description_band", "description_cover"] as const;
const publicUrl = /^https?:\/\//i;

function savedCoverUrl(assets: Assets) {
  const latest = assets.filter((asset) => asset.kind === "cover" && !asset.publicUrl)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))[0];
  return latest ? `/api/storage/download?assetId=${latest.id}&redirect=1` : "";
}

export function SavedEpisodeCover({ assets }: { assets: Assets }) {
  const source = savedCoverUrl(assets);
  return source ? <CoverPreview key={source} source={source} sidebar /> : null;
}

export function EpisodeImagesPanel({ episode, settings, onAssetsChanged }: {
  episode: EpisodeCalendarItem;
  settings: CoverSettings;
  onAssetsChanged: (update: (assets: Assets) => Assets) => void;
}) {
  const storedSource = episode.assets.find((asset) => asset.kind === "cover" && asset.publicUrl)?.publicUrl ?? "";
  const [links, setLinks] = useState<Links>(() => ({
    cover: storedSource,
    description_logo: episode.assets.find((asset) => asset.kind === "description_logo" && asset.publicUrl)?.publicUrl ?? "",
    description_band: episode.assets.find((asset) => asset.kind === "description_band" && asset.publicUrl)?.publicUrl ?? "",
    description_cover: episode.assets.find((asset) => asset.kind === "description_cover" && asset.publicUrl)?.publicUrl ?? "",
  }));
  const [preview, setPreview] = useState("");
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [pending, startTransition] = useTransition();
  const fileUrl = savedCoverUrl(episode.assets);
  const image = preview || fileUrl || storedSource;
  const source = links.cover.trim();
  const canGenerate = publicUrl.test(source) && URL.canParse(source);
  const query = episodeImageSearch(settings, episode) || episode.topic;
  const searchUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`;

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function linkField(kind: keyof Links) {
    return <label>{linkLabels[kind]} (URL)
      <input type="url" value={links[kind]} maxLength={2000} disabled={pending} placeholder="https://"
        onChange={(event) => setLinks((current) => ({ ...current, [kind]: event.target.value }))} />
    </label>;
  }

  async function storeLinks(next: Partial<Links>) {
    const result = await saveEpisodeImageLinks({ episodeId: episode.id, links: next });
    if (!result.ok || !result.data) throw new Error(result.ok ? "O Audia não retornou as imagens salvas." : result.error);
    const saved = result.data.map(({ id, kind, url }) => ({ id, kind, publicUrl: url, altText: "" }));
    onAssetsChanged((current) => [...current.filter((item) => !item.publicUrl || !(item.kind in next)), ...saved]);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      setMessage(undefined);
      try {
        await storeLinks({
          cover: links.cover.trim(),
          description_logo: links.description_logo.trim(),
          description_band: links.description_band.trim(),
          description_cover: links.description_cover.trim(),
        });
        setMessage({ text: "Imagens salvas." });
      } catch (error) {
        setMessage({ text: error instanceof Error ? error.message : "Não foi possível salvar as imagens.", error: true });
      }
    });
  }

  function generate() {
    startTransition(async () => {
      setMessage({ text: "Montando a capa…" });
      try {
        const file = await buildEpisodeCover(source, episode, settings);
        setPreview(URL.createObjectURL(file));
        await storeLinks({ cover: source });
        const asset = await uploadEpisodeAsset(episode.id, file, "cover", (text) => setMessage({ text }));
        onAssetsChanged((current) => [...current, {
          id: asset.id, kind: asset.kind, altText: asset.fileName, createdAt: new Date().toISOString(),
        }]);
        setMessage({ text: "Capa gerada e salva." });
      } catch (error) {
        setMessage({ text: error instanceof Error ? error.message : "Não foi possível gerar a capa.", error: true });
      }
    });
  }

  return <form className="dialog-form episode-editor episode-images" onSubmit={save}>
    <h3>Capa do episódio</h3>
    <div className="episode-cover-card">
      <CoverPreview key={image} source={image} />
      <div className="editor-toolbar">
        <button type="button" className="button-primary" onClick={generate} disabled={pending || !canGenerate}>
          <ImagePlus size={16} aria-hidden="true" /> {preview || fileUrl ? "Gerar nova capa" : "Gerar capa"}
        </button>
        {(preview || fileUrl) && <a className="button-secondary" href={preview || `${fileUrl}&download=1`} download={episodeCoverFileName(episode)}>
          <Download size={16} aria-hidden="true" /> Baixar capa
        </a>}
      </div>
    </div>
    <div className="cover-source-row">
      {linkField("cover")}
      <a className="button-secondary" href={searchUrl} target="_blank" rel="noreferrer">
        <Search size={16} aria-hidden="true" /> Buscar imagem
      </a>
    </div>
    <fieldset className="description-images">
      <legend>Imagens da descrição</legend>
      <p className="dialog-hint">Os links salvos entram na prévia e no HTML da descrição.</p>
      {descriptionFields.map((kind) => <div key={kind}>{linkField(kind)}</div>)}
    </fieldset>
    <div className="editor-toolbar">
      <button className="button-primary" disabled={pending}>Salvar imagens</button>
      {message && <span className={message.error ? "form-error" : "dialog-hint"} role={message.error ? "alert" : "status"}>{message.text}</span>}
    </div>
  </form>;
}

function CoverPreview({ source, sidebar = false }: { source: string; sidebar?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (sidebar && broken) return null;
  return <div className={sidebar ? "cover-preview detail-cover" : "cover-preview"}>
    {source && !broken
      ? <Image src={source} alt={sidebar ? "Capa do episódio" : "Prévia da capa do episódio"}
          unoptimized width={176} height={176} referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      : <span>{broken ? "A capa não carregou" : "Sem capa"}</span>}
  </div>;
}
