import "server-only";

export async function completeWithOpenRouter(prompt: string) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("Configure OPENROUTER_API_KEY para gerar conteúdo.");

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "http://localhost:3000",
      "X-Title": "Audia",
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL ?? "openrouter/free",
      messages: [
        { role: "system", content: "Você é assistente editorial de podcasts. Escreva em português brasileiro, siga o formato solicitado e não invente fatos ou fontes. Quando faltarem informações, sinalize isso claramente." },
        { role: "user", content: prompt },
      ],
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("OpenRouter não conseguiu gerar o conteúdo. Confira a chave e o modelo configurado.");
  const payload = await response.json() as { choices?: { message?: { content?: string | { type: string; text?: string }[] } }[] };
  const content = payload.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content : content?.map((part) => part.text ?? "").join("");
  if (!text?.trim()) throw new Error("O modelo retornou uma resposta vazia.");
  return text.trim();
}
