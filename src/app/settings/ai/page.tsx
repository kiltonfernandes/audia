import Link from "next/link";
import { redirect } from "next/navigation";
import { AiEndpointsPanel } from "@/features/integrations/ai-endpoints-panel";
import { SettingsTabs } from "@/features/integrations/settings-tabs";
import { getCurrentUserId } from "@/server/auth/session";
import { listAiEndpoints } from "@/server/ai/endpoints";

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const ownerId = await getCurrentUserId();
  if (!ownerId) redirect("/sign-in");
  const endpoints = await listAiEndpoints(ownerId);

  return <main className="settings-shell">
    <div className="settings-inner">
      <Link href="/" className="back-link">← Produção editorial</Link>
      <p className="eyebrow">Configurações</p>
      <h1>Endpoints de IA</h1>
      <SettingsTabs current="ai" />
      <AiEndpointsPanel endpoints={endpoints} />
    </div>
  </main>;
}
