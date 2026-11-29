"use client";

import { useEffect, useRef, useState } from "react";
import { uploadEpisodeAsset } from "./episode-upload";
import { clearRecordingDraft, readRecordingDraft, saveRecordingBlock } from "./recording-draft";
import type { EpisodeCalendarItem } from "./types";

async function lockRecording(episodeId: string): Promise<() => void> {
  if (!navigator.locks) return () => {};
  return new Promise((resolve, reject) => {
    navigator.locks.request(`audia-recording:${episodeId}`, { ifAvailable: true }, async (lock) => {
      if (!lock) {
        reject(new Error("Já existe uma gravação aberta para este episódio em outra aba."));
        return;
      }
      await new Promise<void>((release) => resolve(release));
    }).catch(reject);
  });
}

export function EpisodeRecorder({ episodeId, onSave }: {
  episodeId: string;
  onSave: (asset: EpisodeCalendarItem["assets"][number]) => void;
}) {
  const active = useRef<MediaRecorder | null>(null);
  const mounted = useRef(false);
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [pending, setPending] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    readRecordingDraft(episodeId).then((saved) => {
      if (!cancelled) {
        setDraft(saved ? { file: saved, url: URL.createObjectURL(saved) } : null);
        setReady(true);
      }
    }).catch(() => {
      if (!cancelled) setMessage("O navegador não disponibilizou o armazenamento local da gravação.");
    });
    return () => {
      cancelled = true;
      mounted.current = false;
      const recorder = active.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
    };
  }, [episodeId]);

  useEffect(() => {
    const url = draft?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [draft]);

  async function record() {
    if (active.current || draft) return;
    setPending(true);
    setMessage("");
    let stream: MediaStream | undefined;
    let release: (() => void) | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("Este navegador não oferece gravação de microfone.");
      }
      release = await lockRecording(episodeId);
      const existing = await readRecordingDraft(episodeId);
      if (existing && mounted.current) setDraft({ file: existing, url: URL.createObjectURL(existing) });
      if (existing || !mounted.current) { release(); return; }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { stream.getTracks().forEach((track) => track.stop()); release(); return; }
      const recorder = new MediaRecorder(stream);
      active.current = recorder;
      const chunks: Blob[] = [];
      let saved: Promise<unknown> = Promise.resolve();
      let saveError = false;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        const index = chunks.length;
        chunks.push(event.data);
        saved = saved.then(() => saveRecordingBlock({ episodeId, index, chunk: event.data })).catch(() => {
          saveError = true;
          if (mounted.current) setMessage("O backup local falhou. Termine a gravação e baixe o arquivo.");
        });
      };
      recorder.onstop = async () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
        active.current = null;
        await saved;
        release?.();
        if (!mounted.current) return;
        const recording = await readRecordingDraft(episodeId).catch(() => null);
        const type = chunks[0]?.type || recorder.mimeType;
        const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        const file = !saveError && recording ? recording : chunks.length
          ? new File(chunks, `gravacao-${episodeId.slice(0, 8)}.${extension}`, { type })
          : null;
        setDraft(file ? { file, url: URL.createObjectURL(file) } : null);
        setRecording(false);
        setPending(false);
      };
      recorder.start(1000);
      setRecording(true);
    } catch (error) {
      active.current = null;
      release?.();
      stream?.getTracks().forEach((track) => track.stop());
      setMessage(error instanceof Error ? error.message : "O microfone não pôde ser aberto.");
    } finally {
      if (mounted.current) setPending(false);
    }
  }

  async function dismissDraft() {
    if (!window.confirm("Descartar a gravação salva neste navegador?")) return;
    setPending(true);
    try {
      await clearRecordingDraft(episodeId);
      setDraft(null);
      setUploaded(false);
      setMessage("Rascunho descartado.");
    } catch {
      setMessage("Não foi possível descartar o rascunho.");
    } finally {
      setPending(false);
    }
  }

  async function upload() {
    if (!draft) return;
    setPending(true);
    try {
      const saved = await uploadEpisodeAsset(episodeId, draft.file, "raw_audio", setMessage);
      onSave({ id: saved.id, kind: saved.kind, altText: saved.fileName });
      setUploaded(true);
      setMessage("Áudio bruto salvo no episódio.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao salvar o áudio bruto.");
    } finally {
      setPending(false);
    }
  }

  return <details className="episode-editor audio-workspace">
    <summary>Gravar pelo microfone</summary>
    <div className="editor-toolbar">
      {recording
        ? <button type="button" className="button-primary" disabled={pending} onClick={() => {
          if (active.current?.state !== "recording") return;
          setPending(true);
          active.current.stop();
        }}>Encerrar gravação</button>
        : <button type="button" className="button-primary" disabled={!ready || pending || Boolean(draft)} onClick={() => void record()}>Iniciar gravação</button>}
      {recording && <span role="status" className="dialog-hint">Gravando…</span>}
    </div>
    {draft && <>
      <audio src={draft.url} controls aria-label="Prévia da gravação" />
      <div className="editor-toolbar">
        <a className="button-secondary" href={draft.url} download={draft.file.name}>Baixar gravação</a>
        <button className="button-secondary" disabled={pending || uploaded} onClick={() => void upload()}>Salvar áudio bruto</button>
        <button className="button-secondary" disabled={pending} onClick={() => void dismissDraft()}>Descartar rascunho</button>
      </div>
    </>}
    {message && <p role="status" className="dialog-hint">{message}</p>}
  </details>;
}
