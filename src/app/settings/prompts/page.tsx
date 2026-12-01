import Link from "next/link";
import { redirect } from "next/navigation";
import { DescriptionPromptForm } from "@/features/episodes/description-prompt-form";
import { ResearchSettingsForm } from "@/features/episodes/research-settings-form";
import { SettingsTabs } from "@/features/integrations/settings-tabs";
import { getDescriptionPrompt, getResearchSettings } from "@/server/ai/prompt-settings";
import { getCurrentUserId } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function PromptSettingsPage() {
  const ownerId = await getCurrentUserId();
  if (!ownerId) redirect("/sign-in");
  const [settings, descriptionPrompt] = await Promise.all([getResearchSettings(ownerId), getDescriptionPrompt(ownerId)]);

  return <main className="settings-shell">
    <div className="settings-inner">
      <Link href="/" className="back-link">← Produção editorial</Link>
      <p className="eyebrow">Configurações</p>
      <h1>System prompt</h1>
      <SettingsTabs current="prompts" />
      <div className="prompt-settings">
        <ResearchSettingsForm settings={settings} />
        <DescriptionPromptForm prompt={descriptionPrompt} />
      </div>
    </div>
  </main>;
}
