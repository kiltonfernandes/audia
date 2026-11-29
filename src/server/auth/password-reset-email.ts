import "server-only";

const apiKey = process.env.RESEND_API_KEY?.trim();
const from = process.env.AUTH_EMAIL_FROM?.trim() || "Audia <onboarding@resend.dev>";

export const passwordResetEmailEnabled = Boolean(apiKey);

export async function sendPasswordResetEmail(email: string, url: string) {
  if (!apiKey) return;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Redefina sua senha do Audia",
        text: [
          "Use o link abaixo para escolher uma nova senha para o Audia.",
          url,
          "O link vale por 30 minutos. Se você não solicitou essa alteração, ignore este e-mail.",
        ].join("\n\n"),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) console.error("Falha no envio de recuperação pelo Resend.", { status: response.status });
  } catch {
    console.error("Não foi possível conectar ao Resend para enviar a recuperação de senha.");
  }
}
