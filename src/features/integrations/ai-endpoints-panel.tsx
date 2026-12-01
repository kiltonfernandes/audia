"use client";

import { useState, useTransition, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Plus, Zap } from "lucide-react";
import { moveAiEndpoint, removeAiEndpoint, saveAiEndpoint } from "./ai-endpoint-actions";
import { openRouterChatEndpoint, type AiEndpoint, type AiEndpointKind } from "./ai-endpoint-types";
import { useOpenRouterProgress } from "./openrouter-progress";

type EditableEndpoint = Omit<AiEndpoint, "id" | "priority"> & { id?: string };
type EndpointOrder = Pick<AiEndpoint, "id" | "priority">[];

export function AiEndpointsPanel({ endpoints }: { endpoints: AiEndpoint[] }) {
  return <div className="ai-queues">
    <p className="setup-copy">O Audia tenta os endpoints ativos na ordem da fila. Se um falhar, tenta o próximo.</p>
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

  function updateOrder(order: EndpointOrder) {
    const priorities = new Map(order.map(({ id, priority }) => [id, priority]));
    setEndpoints((current) => current.map((item) => ({
      ...item, priority: priorities.get(item.id) ?? item.priority,
    })));
  }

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
    {sorted.map((endpoint, index) => <EndpointEditor key={endpoint.id} initial={endpoint}
      queuePosition={{ index, total: sorted.length, onMove: updateOrder }} onSaved={(saved) => {
      setEndpoints((current) => current.map((item) => item.id === saved.id ? saved : item));
    }} onRemove={() => setEndpoints((current) => current.filter((item) => item.id !== endpoint.id))} />)}
    {adding && <EndpointEditor initial={{ kind, model: "", active: true }}
      onSaved={(endpoint) => { setEndpoints((current) => [...current, endpoint]); setAdding(false); }}
      onRemove={() => setAdding(false)} />}
  </section>;
}

function EndpointEditor({ initial, queuePosition, onSaved, onRemove }: {
  initial: EditableEndpoint;
  queuePosition?: { index: number; total: number; onMove: (order: EndpointOrder) => void };
  onSaved: (endpoint: AiEndpoint) => void;
  onRemove: () => void;
}) {
  const [model, setModel] = useState(initial.model);
  const [endpointUrl, setEndpointUrl] = useState(openRouterChatEndpoint);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const runAi = useOpenRouterProgress();
  const changed = !initial.id || model !== initial.model || endpointUrl !== openRouterChatEndpoint;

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
      const result = await saveAiEndpoint({ id: initial.id, kind: initial.kind, model, endpointUrl, active });
      if (!result.ok) {
        setMessage({ text: result.error, error: true });
        return;
      }
      setModel(result.endpoint.model);
      setEndpointUrl(openRouterChatEndpoint);
      onSaved(result.endpoint);
      setMessage({ text: "Endpoint salvo." });
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending && changed) save(initial.active);
  }

  function test(id: string) {
    perform(async () => {
      const result = await runAi({ kind: "test", endpointId: id });
      setMessage(result.ok ? { text: "O endpoint respondeu ao teste." } : { text: result.error, error: true });
    });
  }

  function remove(id: string) {
    if (!window.confirm(`Remover o endpoint ${initial.model}?`)) return;
    perform(async () => {
      const result = await removeAiEndpoint(id);
      if (result.ok) onRemove();
      else setMessage({ text: result.error, error: true });
    });
  }

  function move(id: string, direction: -1 | 1) {
    perform(async () => {
      const result = await moveAiEndpoint(id, direction);
      if (result.ok) {
        queuePosition?.onMove(result.order);
        setMessage({ text: "Ordem atualizada." });
      } else setMessage({ text: result.error, error: true });
    });
  }

  return <form className="dialog-form ai-endpoint" onSubmit={submit} aria-label={initial.model || "Novo endpoint"}>
    <fieldset className="ai-endpoint-fields" disabled={pending}>
      <label>Modelo<input value={model} onChange={(event) => setModel(event.target.value)} placeholder="provedor/modelo" maxLength={200} autoComplete="off" spellCheck={false} required /></label>
      <label>Endpoint<input type="url" value={endpointUrl} onChange={(event) => setEndpointUrl(event.target.value)} maxLength={200} autoComplete="off" spellCheck={false} required /></label>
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
        {queuePosition && queuePosition.total > 1 && <>
          <button type="button" className="button-secondary" onClick={() => move(initial.id!, -1)}
            disabled={pending || changed || queuePosition.index === 0} aria-label="Subir na fila" title="Subir na fila">
            <ArrowUp size={14} aria-hidden="true" />
          </button>
          <button type="button" className="button-secondary" onClick={() => move(initial.id!, 1)}
            disabled={pending || changed || queuePosition.index === queuePosition.total - 1} aria-label="Descer na fila" title="Descer na fila">
            <ArrowDown size={14} aria-hidden="true" />
          </button>
        </>}
        <button type="button" className="button-secondary danger-icon" onClick={() => remove(initial.id!)} disabled={pending}>Remover</button>
      </> : <button type="button" className="button-secondary" onClick={onRemove} disabled={pending}>Cancelar</button>}
    </div>
    {message && <p className={message.error ? "form-error" : "setup-copy"} role={message.error ? "alert" : "status"}>{message.text}</p>}
  </form>;
}
