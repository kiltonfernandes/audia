import Link from "next/link";

const tabs = [
  ["ai", "Endpoints de IA", "/settings/ai"],
  ["prompts", "System prompt", "/settings/prompts"],
  ["integrations", "Integrações", "/settings/integrations"],
] as const;

export function SettingsTabs({ current }: { current: (typeof tabs)[number][0] }) {
  return <nav className="settings-tabs" aria-label="Configurações">
    {tabs.map(([id, label, href]) => <Link key={id} aria-current={current === id ? "page" : undefined} href={href}>
      {label}
    </Link>)}
  </nav>;
}
