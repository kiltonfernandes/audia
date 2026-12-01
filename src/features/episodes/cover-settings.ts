import { z } from "zod";

export const coverColors = [
  ["#623367", "Roxo"],
  ["#8589bb", "Lavanda"],
  ["#38394c", "Grafite"],
  ["#e2d7d2", "Marfim"],
  ["#df757f", "Coral"],
] as const;

export const coverModes = ["overlay", "clean"] as const;
export const imageLink = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]);
export const maxProgramLogoLength = 130_000;
const logo = z.union([imageLink, z.string().max(maxProgramLogoLength).regex(/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/]+={0,2}$/)]);
export const coverSettingsSchema = z.object({
  coverLabel: z.string().trim().max(40),
  coverColor: z.enum(coverColors.map(([color]) => color)),
  coverMode: z.enum(coverModes),
  logoUrl: logo,
  imageSearchQuery: z.string().trim().max(500),
});
export type CoverSettings = z.infer<typeof coverSettingsSchema>;

export const defaultCoverSettings: CoverSettings = {
  coverLabel: "",
  coverColor: "#623367",
  coverMode: "overlay",
  logoUrl: "",
  imageSearchQuery: "",
};

export function episodeImageSearch(settings: CoverSettings, theme: { band: string; album: string; news: string }) {
  const query = settings.imageSearchQuery
    .replaceAll("{banda}", theme.band)
    .replaceAll("{album}", theme.album)
    .replaceAll("{assunto}", theme.news)
    .trim();
  if (query) return query;
  return theme.band ? `foto promocional da banda de metal ${theme.band} (álbum ${theme.album})` : theme.news;
}
