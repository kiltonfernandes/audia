"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveDescriptionPrompt } from "./research-settings-actions";

export function DescriptionPromptForm({ prompt }: { prompt: string }) {
  const [draft, setDraft] = useState(prompt);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [pending, startTransition] = useTransition();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      setMessage(undefined);
      try {
        const result = await saveDescriptionPrompt(draft);
        if (!result.ok) {
          setMessage({ text: result.error, error: true });
          return;
        }
        setDraft(result.prompt);
        setMessage({ text: "Prompt da descrição salvo." });
      } catch {
        setMessage({ text: "Não foi possível salvar o prompt da descrição.", error: true });
      }
    });
  }

  return <form className="settings-card dialog-form" onSubmit={save}>
    <header className="settings-card-head"><div>
      <h2>Descrição do episódio</h2>
      <p>Instruções usadas na geração manual e na produção automática.</p>
    </div></header>
    <label>Prompt da descrição
      <textarea value={draft} required maxLength={8_000} rows={6} disabled={pending}
        onChange={(event) => setDraft(event.target.value)} />
    </label>
    <div className="editor-toolbar">
      <button className="button-primary" disabled={pending}>Salvar prompt</button>
      {message && <span className={message.error ? "form-error" : "dialog-hint"} role={message.error ? "alert" : "status"}>{message.text}</span>}
    </div>
  </form>;
}
