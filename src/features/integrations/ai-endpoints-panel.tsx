"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Plus, Zap } from "lucide-react";
import { removeAiEndpoint, saveAiEndpoint, testAiEndpoint } from "./ai-endpoint-actions";
import { openRouterBaseUrl, openRouterDefaultSecret, type AiEndpoint, type AiEndpointKind } from "./ai-endpoint-types";

type EditableEndpoint = Omit<AiEndpoint, "id"> & { id?: string };

export function AiEndpointsPanel({ endpoints }: { endpoints: AiEndpoint[] }) {
  return <div className="ai-queues">
    <p className="setup-copy">O Audia tenta os endpoints ativos da menor para a maior prioridade. Se um falhar, tenta o próximo.</p>
    <EndpointQueue kind="research" title="Fila de pesquisa" endpoints={endpoints.filter((item) => item.kind === "research")} />
    <EndpointQueue kind="execution" title="Fila de escrita" endpoints={endpoints.filter((item) => item.kind === "execution")} />
  </div>;
}

function EndpointQueue({ kind, title, endpoints: initialEndpoints }: {
  kind: AiEndpointKind;
  title: string;
  endpoints: AiEndpoint[];
}) {
  const [endpoints, setEndpoints] = useState(initialEndpoints);
  const [adding, setAdding] = useState(false);
  const sorted = [...endpoints].sort((a, b) => a.priority - b.priority);
  const nextPriority = Math.min(9999, (sorted.at(-1)?.priority ?? 0) + 1);

  return <section className="settings-card ai-queue" aria-labelledby={`ai-queue-${kind}`}>
    <header className="ai-queue-heading">
      <div>
        <h2 id={`ai-queue-${kind}`}>{title}</h2>
        <p className="setup-copy">{kind === "research" ? "Pesquisa com IA na ficha do episódio." : "Rascunhos de pauta, descrição e mencionados."}</p>
      </div>
      <button type="button" className="button-secondary" onClick={() => setAdding(true)} disabled={adding}>
        <Plus size={15} aria-hidden="true" /> Adicionar endpoint
      </button>
    </header>
    {sorted.length === 0 && !adding && <p className="empty-settings">
      {kind === "research" ? "Adicione um modelo para pesquisar com IA." : "A escrita usa o modelo configurado no Vercel enquanto a fila estiver vazia."}
    </p>}
    {sorted.map((endpoint) => <EndpointEditor key={endpoint.id} initial={endpoint} onSaved={(saved) => {
      setEndpoints((current) => current.map((item) => item.id === saved.id ? saved : item));
    }} onRemove={() => setEndpoints((current) => current.filter((item) => item.id !== endpoint.id))} />)}
    {adding && <EndpointEditor initial={{ kind, name: "", model: "", secretName: openRouterDefaultSecret, priority: nextPriority, active: true }}
      onSaved={(endpoint) => { setEndpoints((current) => [...current, endpoint]); setAdding(false); }}
      onRemove={() => setAdding(false)} />}
  </section>;
}

function EndpointEditor({ initial, onSaved, onRemove }: {
  initial: EditableEndpoint;
  onSaved: (endpoint: AiEndpoint) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [model, setModel] = useState(initial.model);
  const [secretName, setSecretName] = useState(initial.secretName);
  const [priority, setPriority] = useState(String(initial.priority));
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const changed = !initial.id || name !== initial.name || model !== initial.model || secretName !== initial.secretName || priority !== String(initial.priority);

  function perform(action: () => Promise<void>) {
    startTransition(async () => {
      setMessage(null);
      try {
        await action();
      } catch {
        setMessage({ text: "Não foi possível concluir. Tente novamente.", error: true });
      }
    });
  }

  function save(active: boolean) {
    perform(async () => {
      const result = await saveAiEndpoint({ id: initial.id, kind: initial.kind, name, model, secretName, priority: Number(priority), active });
      if (!result.ok) {
        setMessage({ text: result.error, error: true });
        return;
      }
      setName(result.endpoint.name);
      setModel(result.endpoint.model);
      setSecretName(result.endpoint.secretName);
      setPriority(String(result.endpoint.priority));
      onSaved(result.endpoint);
      setMessage({ text: "Endpoint salvo." });
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending && changed && priority !== "") save(initial.active);
  }

  function test(id: string) {
    perform(async () => {
      const result = await testAiEndpoint(id);
      setMessage(result.ok ? { text: "O endpoint respondeu ao teste." } : { text: result.error, error: true });
    });
  }

  function remove(id: string) {
    if (!window.confirm(`Remover o endpoint ${initial.name}?`)) return;
    perform(async () => {
      const result = await removeAiEndpoint(id);
      if (result.ok) onRemove();
      else setMessage({ text: result.error, error: true });
    });
  }

  return <form className="dialog-form ai-endpoint" onSubmit={submit} aria-label={initial.name || "Novo endpoint"}>
    <fieldset className="ai-endpoint-fields" disabled={pending}>
      <label>Nome<input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required /></label>
      <label>Base URL<input value={openRouterBaseUrl} readOnly onFocus={(event) => event.currentTarget.select()} /></label>
      <label>Modelo<input value={model} onChange={(event) => setModel(event.target.value)} placeholder="provedor/modelo" maxLength={200} spellCheck={false} required /></label>
      <label>Secret da chave<input value={secretName} onChange={(event) => setSecretName(event.target.value.toUpperCase())} maxLength={100} autoComplete="off" spellCheck={false} required /></label>
      <label>Prioridade<input value={priority} onChange={(event) => setPriority(event.target.value)} type="number" min={0} max={9999} step={1} required /></label>
    </fieldset>
    <div className="editor-toolbar">
      {initial.id && <span className="endpoint-status" data-active={initial.active}>{initial.active ? "Ativo" : "Inativo"}</span>}
      <button className="button-primary" disabled={pending || !changed}>Salvar</button>
      {initial.id ? <>
        <button type="button" className="button-secondary" onClick={() => save(!initial.active)} disabled={pending || changed}>
          {initial.active ? "Desativar" : "Ativar"}
        </button>
        <button type="button" className="button-secondary" onClick={() => test(initial.id!)} disabled={pending || changed}>
          <Zap size={14} aria-hidden="true" /> Testar
        </button>
        <button type="button" className="button-secondary danger-icon" onClick={() => remove(initial.id!)} disabled={pending}>Remover</button>
      </> : <button type="button" className="button-secondary" onClick={onRemove} disabled={pending}>Cancelar</button>}
    </div>
    {message && <p className={message.error ? "form-error" : "setup-copy"} role={message.error ? "alert" : "status"}>{message.text}</p>}
  </form>;
}
