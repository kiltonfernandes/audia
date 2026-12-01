"use client";

import Image from "next/image";
import { Upload } from "lucide-react";
import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { coverColors, maxProgramLogoLength, type CoverSettings } from "@/features/episodes/cover-settings";

async function readProgramLogo(file: File) {
  if (file.size > 10 * 1024 * 1024) throw new Error("Selecione uma imagem de até 10 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("O navegador não conseguiu preparar o logo.");
    for (const maxSide of [384, 256, 160]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/webp", 0.87);
      if (data.length <= maxProgramLogoLength) return data;
    }
    throw new Error("Não foi possível reduzir o logo. Tente uma imagem mais leve.");
  } finally {
    bitmap.close();
  }
}

export function ProgramCoverFields({ settings, setSettings, pending, setPending, disabled }: {
  settings: CoverSettings;
  setSettings: Dispatch<SetStateAction<CoverSettings>>;
  pending: boolean;
  setPending: (value: boolean) => void;
  disabled: boolean;
}) {
  const logoInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const uploaded = settings.logoUrl.startsWith("data:image/");
  const source = uploaded || (/^https?:\/\//i.test(settings.logoUrl) && URL.canParse(settings.logoUrl)) ? settings.logoUrl : "";

  async function chooseLogo(file: File) {
    setPending(true);
    setError("");
    try {
      const logoUrl = await readProgramLogo(file);
      setSettings((current) => ({ ...current, logoUrl }));
    } catch (issue) {
      setError(issue instanceof DOMException ? "Selecione um arquivo de imagem válido."
        : issue instanceof Error ? issue.message : "Não foi possível preparar o logo.");
    } finally {
      setPending(false);
    }
  }

  return <fieldset className="program-cover-settings" disabled={disabled}>
    <legend>Capa</legend>
    <div className="form-grid">
      <label>Rótulo superior<input value={settings.coverLabel} maxLength={40} placeholder="Ex.: RESENHA"
        onChange={(event) => setSettings((current) => ({ ...current, coverLabel: event.target.value }))} /></label>
      <label>Modo<select value={settings.coverMode}
        onChange={(event) => setSettings((current) => ({ ...current, coverMode: event.target.value === "clean" ? "clean" : "overlay" }))}>
        <option value="overlay">Com textos sobre a arte</option>
        <option value="clean">Arte limpa</option>
      </select></label>
    </div>
    <div>
      <strong className="cover-field-label">Logo do programa</strong>
      <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/avif" hidden
        disabled={pending} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void chooseLogo(file);
        }} />
      <div className="editor-toolbar">
        <button type="button" className="button-secondary" onClick={() => logoInput.current?.click()} disabled={pending}>
          <Upload size={15} aria-hidden="true" /> {pending ? "Preparando imagem…" : "Enviar imagem"}
        </button>
        {source && <Image className="program-logo-preview" src={source} alt="Logo do programa" width={48} height={48} unoptimized referrerPolicy="no-referrer" />}
        {settings.logoUrl && <button type="button" className="button-secondary" disabled={pending}
          onClick={() => { setError(""); setSettings((current) => ({ ...current, logoUrl: "" })); }}>Remover logo</button>}
      </div>
      {!source && <p className="dialog-hint">O logo Heavynauta é usado por padrão.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
    <details>
      <summary>Usar link para o logo</summary>
      <label>URL do logo<input type="url" maxLength={2000} value={uploaded ? "" : settings.logoUrl} placeholder="https://" disabled={pending}
        onChange={(event) => setSettings((current) => ({ ...current, logoUrl: event.target.value }))} /></label>
    </details>
    <div role="group" aria-label="Cor de destaque">
      <strong className="cover-field-label">Cor de destaque</strong>
      <div className="program-cover-colors">
        {coverColors.map(([value, label]) => <button key={value} type="button" aria-label={label} title={label}
          aria-pressed={settings.coverColor === value} style={{ backgroundColor: value }}
          onClick={() => setSettings((current) => ({ ...current, coverColor: value }))} />)}
      </div>
    </div>
    <label>Consulta no Google Imagens<input value={settings.imageSearchQuery} maxLength={500}
      placeholder="Ex.: foto promocional de {banda} {album}"
      onChange={(event) => setSettings((current) => ({ ...current, imageSearchQuery: event.target.value }))} /></label>
  </fieldset>;
}
