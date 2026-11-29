"use client";

import { FormEvent, useState } from "react";
import { Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { createMcpKey, revokeMcpKey } from "@/features/integrations/actions";

type KeyRow = { id: string; name: string; tokenPrefix: string; createdAt: string; lastUsedAt: string | null };

export function McpKeysPanel({ keys: initialKeys, endpoint }: { keys: KeyRow[]; endpoint: string }) {
  const [keys, setKeys] = useState(initialKeys);
  const [name, setName] = useState("");
  const [newSecret, setNewSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const result = await createMcpKey(name);
    setBusy(false);
    if (!result.ok) { setError(result.error); return; }
    setName(""); setNewSecret(result.secret);
    setKeys([{ id: crypto.randomUUID(), name, tokenPrefix: result.secret.slice(0, 16), createdAt: new Date().toISOString(), lastUsedAt: null }, ...keys]);
  }

  async function revoke(id: string) {
    const result = await revokeMcpKey(id);
    if (!result.ok) { setError(result.error); return; }
    setKeys(keys.filter((key) => key.id !== id));
  }

  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { setError("Não foi possível copiar. Selecione e copie a chave manualmente."); }
  }

  return <section className="settings-card"><header className="settings-card-head"><span className="settings-icon"><KeyRound size={18} /></span><div><h2>Chaves MCP do Audia</h2><p>Chaves pessoais para clientes MCP chamarem ferramentas seguras do seu workspace.</p></div></header>
    <div className="mcp-capabilities"><span>Listar podcasts</span><span>Buscar episódios</span><span>Obter links temporários de arquivos</span></div>
    {newSecret && <div className="new-key-panel"><strong>Copie e guarde esta chave agora</strong><p>Ela não será mostrada novamente. Revogue-a e crie outra se perder o valor.</p><div className="secret-row"><code>{newSecret}</code><button type="button" className="icon-button" onClick={() => void copy(newSecret)} aria-label="Copiar chave">{copied ? <Check size={15} /> : <Copy size={15} />}</button></div><label>URL do servidor MCP<input readOnly value={endpoint} onFocus={(event) => event.currentTarget.select()} /></label><button type="button" className="quiet-button" onClick={() => setNewSecret("")}>Fechar</button></div>}
    <form className="key-create" onSubmit={create}><label htmlFor="mcpKeyName">Nova conexão</label><div><input id="mcpKeyName" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Codex no computador" maxLength={80} required /><button className="button-primary" disabled={busy}><Plus size={15} /> Criar chave</button></div></form>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="key-list">{keys.length ? keys.map((key) => <article className="key-row" key={key.id}><span className="key-leading"><KeyRound size={16} /></span><div><strong>{key.name}</strong><code>{key.tokenPrefix}••••••••</code><small>Criada {new Date(key.createdAt).toLocaleDateString("pt-BR")}{key.lastUsedAt ? ` · Usada por último ${new Date(key.lastUsedAt).toLocaleDateString("pt-BR")}` : " · Ainda não usada"}</small></div><button type="button" className="icon-button danger-icon" onClick={() => void revoke(key.id)} aria-label={`Revogar ${key.name}`} title="Revogar chave"><Trash2 size={15} /></button></article>) : <p className="empty-settings">Nenhuma conexão MCP criada ainda.</p>}</div>
  </section>;
}
