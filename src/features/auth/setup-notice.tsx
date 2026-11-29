export function SetupNotice({ variables = [], databaseIssue }: {
  variables?: string[];
  databaseIssue?: "unreachable" | "unmigrated";
}) {
  const hasVariables = variables.length > 0;
  const title = hasVariables ? "Configure o acesso ao Audia" : "Prepare o banco do Audia";
  const detail = hasVariables
    ? "Confira as variáveis abaixo em Settings → Environment Variables → Production na Vercel. Depois de salvar, faça um novo deploy."
    : databaseIssue === "unmigrated"
      ? "O Audia se conectou ao Turso. Aplique a migração inicial no banco dedicado do Audia com npm run db:migrate."
      : "O Audia não conseguiu consultar o Turso. Confira se a URL e o token são do mesmo banco e se o token ainda está válido.";

  return (
    <main className="setup-shell">
      <div className="setup-card">
        <div className="brand-lockup"><span className="brand-mark">a</span><span>audia</span></div>
        <p className="eyebrow">Configuração inicial</p>
        <h1>{title}</h1>
        <p className="setup-copy">{detail}</p>
        {hasVariables && (
          <div className="setup-list">
            {variables.map((name) => (
              <div key={name}><span className="setup-dot" /><div><code>{name}</code></div></div>
            ))}
          </div>
        )}
        <p className="setup-foot">OpenRouter e R2 podem ser configurados depois do primeiro login.</p>
      </div>
    </main>
  );
}
