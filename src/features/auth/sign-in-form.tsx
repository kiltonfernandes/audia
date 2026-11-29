"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function SignInForm() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setBusy(true);
    try {
      const result = creating
        ? await authClient.signUp.email({ name: String(form.get("name") ?? "").trim(), email, password })
        : await authClient.signIn.email({ email, password });
      if (result.error) setError(result.error.message ?? "Não foi possível autenticar.");
      else { router.replace("/"); router.refresh(); }
    } catch {
      setError("Não foi possível conectar ao serviço de autenticação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <Link href="/" className="brand-lockup"><span className="brand-mark">a</span><span>audia</span></Link>
        <p className="eyebrow">Workspace de podcast</p>
        <h1>{creating ? "Crie sua conta" : "Entre no Audia"}</h1>
        <p className="auth-copy">Organize a produção editorial do seu podcast em um só lugar.</p>
        <form onSubmit={submit} className="auth-form">
          {creating && <label>Seu nome<input name="name" autoComplete="name" required /></label>}
          <label>E-mail<input name="email" type="email" autoComplete="email" required /></label>
          <label>
            Senha
            <input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} minLength={12} required />
            <span>Use ao menos 12 caracteres.</span>
          </label>
          {!creating && <Link href="/forgot-password" className="auth-switch">Esqueci minha senha</Link>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button-primary" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={16} /> : <>{creating ? "Criar conta" : "Entrar"}<ArrowRight size={16} /></>}
          </button>
          <button className="auth-switch" type="button" onClick={() => { setCreating(!creating); setError(""); }}>
            {creating ? "Já tenho uma conta · Entrar" : "Primeira vez? · Criar conta"}
          </button>
        </form>
      </div>
    </main>
  );
}
