import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { McpKeysPanel } from "@/features/integrations/mcp-keys-panel";
import { SettingsTabs } from "@/features/integrations/settings-tabs";
import { auth } from "@/server/auth";
import { listMcpKeys } from "@/features/integrations/actions";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  if (!auth) redirect("/sign-in");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const keys = await listMcpKeys();
  return <main className="settings-shell"><div className="settings-inner"><Link href="/" className="back-link">← Produção editorial</Link><p className="eyebrow">Configurações</p><h1>Integrações</h1><SettingsTabs current="integrations" /><p className="setup-copy">Conecte agentes compatíveis com MCP ao seu workspace Audia.</p><McpKeysPanel keys={keys.map((key) => ({ ...key, createdAt: key.createdAt.toISOString(), lastUsedAt: key.lastUsedAt?.toISOString() ?? null }))} endpoint={`${process.env.APP_URL ?? process.env.BETTER_AUTH_URL ?? "https://seu-dominio"}/api/mcp`} /></div></main>;
}
