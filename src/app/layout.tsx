import type { Metadata } from "next";
import { OpenRouterProgressProvider } from "@/features/integrations/openrouter-progress";
import "./globals.css";

export const metadata: Metadata = {
  title: "Audia · Produção editorial",
  description: "Planeje, produza, grave e publique seus podcasts.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body><OpenRouterProgressProvider>{children}</OpenRouterProgressProvider></body></html>;
}
