"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

type RecoveryFormProps =
  | { mode: "request"; available: boolean }
  | { mode: "reset"; token: string | null };

export function PasswordRecoveryForm(props: RecoveryFormProps) {
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const [error, setError] = useState("");

  const requesting = props.mode === "request";
  const unavailable = requesting && !props.available;
  const expired = !requesting && (!props.token || invalidLink);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || unavailable || expired) return;

    const values = new FormData(event.currentTarget);
    const password = String(values.get("password") ?? "");
    if (!requesting && password !== values.get("confirmation")) {
      setError("As senhas precisam ser iguais.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const result = props.mode === "request"
        ? await authClient.requestPasswordReset({
            email: String(values.get("email") ?? "").trim(),
            redirectTo: "/reset-password",
          })
        : await authClient.resetPassword({ newPassword: password, token: props.token ?? "" });

      if (!result.error) {
        setCompleted(true);
      } else if (!requesting && result.error.code === "INVALID_TOKEN") {
        setInvalidLink(true);
      } else {
        setError(result.error.status === 429
          ? "Aguarde alguns minutos e tente novamente."
          : "Não foi possível concluir a solicitação. Tente novamente.");
      }
    } catch {
      setError("Não foi possível conectar ao Audia. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <Link href="/" className="brand-lockup"><span className="brand-mark">a</span><span>audia</span></Link>
        <h1>{requesting ? "Recuperar senha" : "Escolher nova senha"}</h1>
        {completed && <p className="auth-copy" role="status">
          {requesting
            ? "Se houver uma conta com esse e-mail, você receberá um link para redefinir a senha. Confira também a caixa de spam."
            : "Senha atualizada. Entre usando sua nova senha."}
        </p>}
        {unavailable && <p className="auth-copy">A recuperação por e-mail ainda não está configurada neste ambiente.</p>}
        {expired && (
          <div className="auth-form">
            <p className="auth-copy">Este link é inválido, venceu ou já foi usado.</p>
            <Link href="/forgot-password" className="button-primary">Solicitar novo link</Link>
          </div>
        )}
        {!unavailable && !expired && !completed && (
          <form className="auth-form" onSubmit={submit}>
            {requesting ? (
              <label>E-mail da conta<input name="email" type="email" autoComplete="email" required /></label>
            ) : (
              <>
                <label>
                  Nova senha
                  <input name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />
                  <span>Use ao menos 12 caracteres.</span>
                </label>
                <label>
                  Confirme a nova senha
                  <input name="confirmation" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />
                </label>
              </>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button-primary" disabled={busy}>
              {busy ? "Aguarde…" : requesting ? "Enviar link" : "Salvar nova senha"}
            </button>
          </form>
        )}
        <div className="auth-form">
          <Link href="/sign-in" className="auth-switch">Voltar para o login</Link>
        </div>
      </div>
    </main>
  );
}
