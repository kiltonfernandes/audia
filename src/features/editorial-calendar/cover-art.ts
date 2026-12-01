import type { CoverSettings } from "@/features/episodes/cover-settings";
import type { EpisodeCalendarItem } from "./types";

const size = 3000;
const textFace = "Impact, Haettenschweiler, 'Arial Narrow', sans-serif";
const brandLogo = "/brand/heavynauta.png";

async function loadImage(url: string): Promise<ImageBitmap> {
  try {
    const response = await fetch(url, {
      credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(6_000),
    });
    if (response.ok) return await createImageBitmap(await response.blob());
  } catch {
    // Some image hosts do not give the browser permission to read pixels.
  }
  const response = await fetch("/api/storage/cover-source", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error ?? "Não foi possível abrir a imagem de base.");
  }
  try {
    return await createImageBitmap(await response.blob());
  } catch {
    throw new Error("O endereço retornou um arquivo que o navegador não conseguiu abrir como imagem.");
  }
}

function drawBackdrop(context: CanvasRenderingContext2D, image: ImageBitmap, color: string) {
  const scale = Math.max(size / image.width, size / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  context.save();
  context.fillStyle = "#08070a";
  context.fillRect(0, 0, size, size);
  context.filter = "grayscale(100%) contrast(128%) brightness(90%)";
  context.drawImage(image, (size - width) / 2, 0, width, height);
  context.restore();

  const shadow = context.createLinearGradient(0, size * 0.40, 0, size);
  shadow.addColorStop(0, "#0000");
  shadow.addColorStop(0.35, "#0005");
  shadow.addColorStop(0.75, "#000c");
  shadow.addColorStop(1, "#08070af9");
  context.fillStyle = shadow;
  context.fillRect(0, size * 0.4, size, size * 0.6);

  // Keep the texture stable when the user generates the same cover again.
  context.strokeStyle = "#e2d7d21a";
  context.lineWidth = 2;
  context.beginPath();
  for (let index = 1; index <= 800; index++) {
    const x = (index * 1259) % size;
    const y = (index * 1741) % size;
    context.moveTo(x, y);
    context.lineTo(x + (index % 69) - 34, y + (index % 23) - 11);
  }
  context.stroke();
  context.strokeStyle = color;
  context.lineWidth = 6;
  context.strokeRect(114, 114, 2772, 2772);
  context.strokeStyle = "#e2d7d280";
  context.lineWidth = 4;
  context.beginPath();
  for (let index = 0; index < 36; index++) {
    const point = (index * 179) % size;
    const inset = 6 + (index * 29) % 44;
    const length = 36 + index * 37 % 186;
    context.moveTo(point, inset);
    context.lineTo(Math.min(size, point + length), inset + 2);
    context.moveTo(size - inset, point);
    context.lineTo(size - inset - 2, Math.min(size, point + length));
    context.moveTo(size - point, size - inset);
    context.lineTo(Math.max(0, size - point - length), size - inset - 2);
    context.moveTo(inset, size - point);
    context.lineTo(inset + 2, Math.max(0, size - point - length));
  }
  context.stroke();
}

function drawHeader(context: CanvasRenderingContext2D, episode: EpisodeCalendarItem, settings: CoverSettings) {
  const [, month, day] = episode.date.split("-");
  const header = settings.coverLabel || (episode.topicType === "news" ? "N O T Í C I A" : "R E S E N H A");
  const date = day && month ? `${day}.${month}` : "--.--";
  context.strokeStyle = settings.coverColor;
  context.lineWidth = 6;
  context.strokeRect(990, 82, 1020, 192);
  context.beginPath();
  context.moveTo(180, 178);
  context.lineTo(950, 178);
  context.moveTo(2050, 178);
  context.lineTo(2370, 178);
  context.stroke();
  context.font = "600 78px 'Arial Narrow', Arial, sans-serif";
  context.textBaseline = "middle";
  context.textAlign = "right";
  context.fillStyle = "#e2d7d2";
  context.fillText(header.toLocaleUpperCase("pt-BR"), 1540, 178, 480);
  context.textAlign = "left";
  context.fillStyle = settings.coverColor;
  context.fillText(date, 1590, 178);
}

function drawTitle(context: CanvasRenderingContext2D, value: string, style: {
  size: number; center: number; maxLines: number; color: string | CanvasGradient; outline?: boolean;
}) {
  const words = value.toLocaleUpperCase("pt-BR").trim().slice(0, 240).split(/\s+/);
  const width = size * 0.8;
  let lines = words;
  let fontSize = style.size;
  for (; fontSize >= 44; fontSize -= 6) {
    context.font = `900 ${fontSize}px ${textFace}`;
    lines = [];
    let line = "";
    for (const word of words) {
      const expanded = line ? `${line} ${word}` : word;
      if (line && context.measureText(expanded).width > width) {
        lines.push(line);
        line = word;
      } else line = expanded;
    }
    if (line) lines.push(line);
    if (lines.length <= style.maxLines && lines.every((text) => context.measureText(text).width <= width)) break;
  }
  if (lines.length > style.maxLines) {
    lines = [...lines.slice(0, style.maxLines - 1), lines.slice(style.maxLines - 1).join(" ")];
  }
  const lineHeight = fontSize * 0.98;
  const top = style.center - lineHeight * (lines.length - 1) / 2;
  context.textBaseline = "middle";
  context.textAlign = "center";
  context.lineJoin = "miter";
  context.lineWidth = Math.max(6, fontSize * 0.053);
  context.strokeStyle = "#08070af1";
  context.fillStyle = style.color;
  lines.forEach((line, index) => {
    const y = top + index * lineHeight;
    if (style.outline) context.strokeText(line, size / 2, y, width);
    context.fillText(line, size / 2, y, width);
  });
  return { bottom: top + (lines.length - 1) * lineHeight + fontSize * 0.4,
    width: Math.min(width, Math.max(...lines.map((line) => context.measureText(line).width))) };
}

function drawAccent(context: CanvasRenderingContext2D, width: number, y: number, color: string) {
  const span = Math.min(size * 0.68, Math.max(size * 0.24, width * 0.9));
  context.save();
  context.translate((size - span) / 2, y);
  context.rotate(-0.035);
  context.strokeStyle = color;
  context.lineWidth = 17;
  context.beginPath();
  for (let line = 0; line < 6; line++) {
    context.moveTo(line * 17, line * 7);
    context.lineTo(span - line * 13, line * 8 - 14);
  }
  context.stroke();
  context.restore();
}

export function episodeCoverFileName(episode: EpisodeCalendarItem) {
  const name = (episode.band ? `${episode.band} ${episode.album}` : episode.news || episode.title)
    .normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 65);
  return `capa-${name || episode.number}.png`;
}

export async function buildEpisodeCover(source: string, episode: EpisodeCalendarItem, settings: CoverSettings): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("O navegador não disponibilizou a montagem da capa.");

  const photo = await loadImage(source);
  try {
    drawBackdrop(context, photo, settings.coverColor);
  } finally {
    photo.close();
  }
  drawHeader(context, episode, settings);
  const logo = await loadImage(settings.logoUrl || brandLogo);
  try {
    if (settings.logoUrl) {
      const scale = Math.min(640 / logo.width, 640 / logo.height);
      context.drawImage(logo, 2290, 54, logo.width * scale, logo.height * scale);
    } else {
      const radius = 255;
      context.save();
      context.beginPath();
      context.arc(2565, 321, radius, 0, 2 * Math.PI);
      context.clip();
      context.drawImage(logo, 82, 84, 860, 860, 2565 - radius, 321 - radius, radius * 2, radius * 2);
      context.restore();
    }
  } finally {
    logo.close();
  }

  if (settings.coverMode === "overlay") {
    const headline = episode.band || episode.news || episode.title;
    const outline = { color: "#f0eceb", outline: true };
    if (episode.band) {
      const band = drawTitle(context, headline, { ...outline, size: 390, center: episode.album ? 1860 : 2160, maxLines: 2 });
      drawAccent(context, band.width, Math.min(band.bottom + 40, 2340), "#a636d7");
      if (episode.album) {
        const violet = context.createLinearGradient(0, 2280, 0, 2800);
        violet.addColorStop(0, "#d293ef");
        violet.addColorStop(1, "#8144a7");
        drawTitle(context, episode.album, { size: 270, center: 2480, maxLines: 2, color: violet });
      }
    } else {
      const news = drawTitle(context, headline, { ...outline, size: 330, center: 2170, maxLines: 4 });
      drawAccent(context, news.width, 1650, settings.coverColor);
    }
  }

  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Não foi possível exportar o PNG.")), "image/png");
  });
  return new File([png], episodeCoverFileName(episode), { type: "image/png" });
}
