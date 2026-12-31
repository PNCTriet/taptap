import { ANIMAL_IDS, STICKER_SRC } from "./stickers";

/** Yellow hand-drawn stickers for every enclosure. */
export const DOODLE_SRC: Record<string, string> = Object.fromEntries(ANIMAL_IDS.map((id) => [id, STICKER_SRC[id]!]));
