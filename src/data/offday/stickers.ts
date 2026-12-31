/** Hand-drawn yellow stickers and silhouettes for the 12 Off Day animals. */
export const ANIMAL_IDS = [
  "ngua",
  "tegiac",
  "gaumeo",
  "huousao",
  "voi",
  "huou",
  "vooc",
  "hama",
  "capybara",
  "soc",
  "meerkat",
  "casau",
] as const;

/** Hidden spots with their own drawing. */
const HIDDEN_ART = ["mimi", "honghac", "vuonbuom", "tuongech", "tuongkhi"];
const DRAWN: readonly string[] = [...ANIMAL_IDS, ...HIDDEN_ART];

export type AnimalArtId = (typeof ANIMAL_IDS)[number];

export const STICKER_SRC: Record<string, string> = Object.fromEntries(
  DRAWN.map((id) => [id, `/offday/animals/${id}-sticker.svg`])
);

export const SILHOUETTE_SRC: Record<string, string> = Object.fromEntries(
  DRAWN.map((id) => [id, `/offday/animals/${id}-silhouette.svg`])
);

export const MASK_SRC: Record<string, string> = Object.fromEntries(
  DRAWN.map((id) => [id, `/offday/animals/${id}-mask.svg`])
);

export const OUTLINE_SRC: Record<string, string> = Object.fromEntries(
  DRAWN.map((id) => [id, `/offday/animals/${id}-outline.svg`])
);

export const OFFDAY_LOGO = "/offday/v2/logo.png";
export const OFFDAY_YELLOW = "#FFE44D";
export const OFFDAY_INK = "#111111";

/** The giraffe statue is the giraffe, and so is anything unknown. */
export function stickerSrc(id: string): string {
  return STICKER_SRC[id] ?? STICKER_SRC.huou!;
}

export function silhouetteSrc(id: string): string {
  return SILHOUETTE_SRC[id] ?? SILHOUETTE_SRC.huou!;
}

export function maskSrc(id: string): string {
  return MASK_SRC[id] ?? MASK_SRC.huou!;
}

export function outlineSrc(id: string): string {
  return OUTLINE_SRC[id] ?? OUTLINE_SRC.huou!;
}

/** Scatter spots for login, filter 3, and recap decorations. */
export const STICKER_SCATTER: { id: string; x: number; y: number; r: number; s: number }[] = [
  { id: "huou", x: 8, y: 10, r: -18, s: 72 },
  { id: "voi", x: 78, y: 6, r: 14, s: 78 },
  { id: "ngua", x: 42, y: 4, r: -8, s: 64 },
  { id: "gaumeo", x: 4, y: 78, r: 12, s: 70 },
  { id: "hama", x: 80, y: 82, r: -16, s: 74 },
  { id: "soc", x: 18, y: 88, r: 20, s: 62 },
  { id: "casau", x: 58, y: 90, r: -10, s: 80 },
  { id: "meerkat", x: 84, y: 28, r: 8, s: 58 },
  { id: "capybara", x: 2, y: 28, r: -12, s: 60 },
  { id: "tegiac", x: 70, y: 70, r: 16, s: 66 },
  { id: "huousao", x: 28, y: 8, r: 10, s: 58 },
  { id: "vooc", x: 48, y: 86, r: -6, s: 60 },
];
