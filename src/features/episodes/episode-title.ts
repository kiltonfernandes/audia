export const episodeTitleVariables = ["banda", "album", "noticia", "data", "dia", "mes", "ano", "genero", "programa", "numero", "ep_number"] as const;

export function titleUsesGenre(template: string) {
  return /\{genero\}/i.test(template);
}

export function genreFromFactSheet(sheet: string) {
  const row = sheet.match(/^\s*\|\s*\**g[eê]nero\**\s*\|\s*([^|\r\n]+)/im);
  const line = sheet.match(/^[\t ]*(?:[-*][\t ]+)?\**g[eê]nero\**[\t ]*:\**[\t ]*(.+)$/im);
  return (row?.[1] ?? line?.[1] ?? "").trim().replace(/^\*+|\*+$/g, "").trim();
}

export function episodeTitle(template: string, input: {
  programName: string;
  productionDate: string;
  episodeNumber: number;
  band: string | null;
  album: string | null;
  news: string | null;
  genre?: string;
}) {
  const [year, month, day] = input.productionDate.split("-");
  const number = String(input.episodeNumber);
  const values: Record<(typeof episodeTitleVariables)[number], string> = {
    banda: input.band ?? "",
    album: input.album ?? "",
    noticia: input.news ?? "",
    data: day && month ? `${day}.${month}` : "",
    dia: day ?? "",
    mes: month ?? "",
    ano: year ?? "",
    genero: input.genre ?? "",
    programa: input.programName,
    numero: number,
    ep_number: number,
  };
  if (template.trim()) {
    const title = template.replace(/\{([a-z][a-z0-9_]*)\}/gi, (_, key: string) => {
      const token = key.toLowerCase() as keyof typeof values;
      return Object.hasOwn(values, token) ? values[token] : "";
    })
      .replace(/\s+([:;,])/g, "$1")
      .replace(/([#:\-–—])\s*(?=[:;,\-–—]|$)/g, "")
      .replace(/\s{2,}/g, " ").trim();
    if (title) return title;
  }
  const theme = input.news ? `Notícia: ${input.news}` : `${input.band} — ${input.album}`;
  return `${input.programName} · Ep. ${number.padStart(2, "0")} — ${theme}`;
}

export function syncPautaTitle(pauta: string, previous: string, title: string) {
  const heading = `# ${previous}`;
  if (pauta === heading || pauta.startsWith(`${heading}\n`) || pauta.startsWith(`${heading}\r\n`)) {
    return `# ${title}${pauta.slice(heading.length)}`;
  }
  return pauta;
}
