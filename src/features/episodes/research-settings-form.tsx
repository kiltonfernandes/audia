"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveResearchSettings } from "./research-settings-actions";
import { researchFields, type ResearchSettings } from "./research-settings";

export function ResearchSettingsForm({ settings }: { settings: ResearchSettings }) {
  const [draft, setDraft] = useState(settings);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [pending, startTransition] = useTransition();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      setMessage(undefined);
      try {
        const result = await saveResearchSettings(draft);
        if (!result.ok) {
          setMessage({ text: result.error, error: true });
          return;
        }
        setDraft(result.settings);
        setMessage({ text: "Configurações de pesquisa salvas." });
      } catch {
        setMessage({ text: "Não foi possível salvar as configurações de pesquisa.", error: true });
      }
    });
  }

  return <form className="settings-card dialog-form research-settings" onSubmit={save}>
    <header className="settings-card-head"><div>
      <h2>Pesquisa do episódio</h2>
      <p>O Audia usa estas instruções ao clicar em Pesquisar com IA.</p>
    </div></header>
    <label>Prompt de sistema
      <textarea value={draft.systemPrompt} required maxLength={8000} rows={6} disabled={pending}
        onChange={(event) => setDraft((current) => ({ ...current, systemPrompt: event.target.value }))} />
    </label>
    <fieldset className="research-field-settings" disabled={pending}>
      <legend>Campos da pesquisa</legend>
      <p className="setup-copy">Campos desligados somem da ficha e ficam fora da pesquisa com IA.</p>
      {researchFields.map(([key, label]) => <label className="research-switch" key={key}>
        <span>{label}</span>
        <input type="checkbox" role="switch" checked={draft.fields[key]}
          onChange={(event) => setDraft((current) => ({ ...current, fields: { ...current.fields, [key]: event.target.checked } }))} />
      </label>)}
    </fieldset>
    <div className="editor-toolbar">
      <button className="button-primary" disabled={pending}>Salvar configurações</button>
      {message && <span className={message.error ? "form-error" : "dialog-hint"} role={message.error ? "alert" : "status"}>{message.text}</span>}
    </div>
  </form>;
}
