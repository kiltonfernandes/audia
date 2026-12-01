"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Circle, Loader2, X } from "lucide-react";
import type { OpenRouterEvent, OpenRouterOperation, OpenRouterResult, OpenRouterUpdate } from "./openrouter-progress-types";

type ProgressState = {
  kind: OpenRouterOperation["kind"];
  container: Element;
  update?: OpenRouterUpdate;
  result?: OpenRouterResult;
};

const headings: Record<ProgressState["kind"], string> = {
  research: "Pesquisa com IA",
  pauta: "Gerar pauta",
  description: "Gerar descrição",
  mentioned: "Gerar mencionados",
  test: "Testar endpoint",
};

const steps = ["Montar chamada", "Enviar ao OpenRouter", "Receber resposta do OpenRouter", "Disponibilizar resultado"];
const OpenRouterProgressContext = createContext<((operation: OpenRouterOperation) => Promise<OpenRouterResult>) | null>(null);

export function useOpenRouterProgress() {
  const run = useContext(OpenRouterProgressContext);
  if (!run) throw new Error("OpenRouterProgressProvider ausente.");
  return run;
}

async function callOpenRouter(
  operation: OpenRouterOperation, signal: AbortSignal, onProgress: (update: OpenRouterUpdate) => void,
): Promise<OpenRouterResult> {
  const response = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(operation),
    signal,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    return { ok: false, error: typeof error?.error === "string" ? error.error : "O Audia não conseguiu iniciar a chamada." };
  }
  if (!response.body) throw new Error("Resposta sem conteúdo.");

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        const event: OpenRouterEvent = JSON.parse(line);
        if (event.type === "result") return event.result;
        onProgress(event.update);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return { ok: false, error: "A conexão foi encerrada antes de chegar o resultado." };
}

export function OpenRouterProgressProvider({ children }: { children: ReactNode }) {
  const active = useRef<AbortController | null>(null);
  const [state, setState] = useState<ProgressState | null>(null);

  async function run(operation: OpenRouterOperation): Promise<OpenRouterResult> {
    if (active.current) return { ok: false, error: "Já há uma chamada em andamento." };
    const controller = new AbortController();
    active.current = controller;
    setState({ kind: operation.kind, container: document.querySelector(".app-shell") ?? document.body });

    try {
      const result = await callOpenRouter(operation, controller.signal, (update) => {
        setState((current) => current && { ...current, update });
      });
      if (!controller.signal.aborted) setState((current) => current && { ...current, result });
      return result;
    } catch {
      if (controller.signal.aborted) return { ok: false, error: "Espera interrompida." };
      const result = { ok: false as const, error: "A conexão falhou. Tente novamente." };
      setState((current) => current && { ...current, result });
      return result;
    } finally {
      active.current = null;
    }
  }

  function close() {
    active.current?.abort();
    setState(null);
  }

  return <OpenRouterProgressContext.Provider value={run}>
    {children}
    {state && createPortal(<OpenRouterProgressDialog state={state} onClose={close} />, state.container)}
  </OpenRouterProgressContext.Provider>;
}

function OpenRouterProgressDialog({ state, onClose }: { state: ProgressState; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  const { update, result } = state;
  const lastStep = update?.stage === "received" ? 2 : update?.stage === "sending" ? 1 : 0;
  const completed = result?.ok ? steps.length : lastStep + (update?.stage === "received" ? 1 : 0);
  const current = result?.ok ? null : Math.min(completed, steps.length - 1);
  const feedback = result
    ? result.ok ? "Resultado disponível." : result.error
    : update?.stage === "received" ? "Processando a resposta."
    : update ? "Aguardando o modelo responder." : "Preparando os dados da chamada.";

  return <dialog className="dialog ai-progress-dialog" ref={dialog} aria-labelledby="ai-progress-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="dialog-head">
      <div><p className="eyebrow">OpenRouter</p><h2 id="ai-progress-title">{headings[state.kind]}</h2></div>
    </header>
    <ol className="ai-progress-steps">
      {steps.map((label, index) => {
        const isCurrent = index === current;
        const isDone = index < completed;
        const Icon = isDone ? Check : isCurrent ? result ? X : Loader2 : Circle;
        return <li key={label} data-state={isDone ? "done" : isCurrent ? result ? "error" : "current" : "pending"}
          aria-current={isCurrent ? "step" : undefined}>
          <Icon size={16} className={isCurrent && !result ? "spin" : undefined} aria-hidden="true" />
          <span>{label}</span>
        </li>;
      })}
    </ol>
    <div className="ai-progress-feedback" role="status">
      {update && <p className="setup-copy"><strong>{update.model}</strong>{update.attempt > 1 && ` · Tentativa ${update.attempt} da fila`}</p>}
      <p className={result && !result.ok ? "form-error" : "setup-copy"}>{feedback}</p>
    </div>
    <div className="editor-toolbar">
      <button type="button" className={result?.ok ? "button-primary" : "button-secondary"} onClick={onClose}>
        {result ? result.ok && state.kind !== "test" ? "Ver resultado" : "Fechar" : "Parar de esperar"}
      </button>
    </div>
  </dialog>;
}
