import Link from "next/link";
import { redirect } from "next/navigation";
import { ResearchSettingsForm } from "@/features/episodes/research-settings-form";
import { SettingsTabs } from "@/features/integrations/settings-tabs";
import { getResearchSettings } from "@/server/ai/research-settings";
import { getCurrentUserId } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function PromptSettingsPage() {
  const ownerId = await getCurrentUserId();
  if (!ownerId) redirect("/sign-in");
  const settings = await getResearchSettings(ownerId);

  return <main className="settings-shell">
    <div className="settings-inner">
      <Link href="/" className="back-link">← Produção editorial</Link>
      <p className="eyebrow">Configurações</p>
      <h1>System prompt</h1>
      <SettingsTabs current="prompts" />
      <ResearchSettingsForm settings={settings} />
    </div>
  </main>;
}
