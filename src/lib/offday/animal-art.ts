/** Photo cut-outs where a licence-clear one exists, else the drawn sticker. */
import { getEgg } from "@/data/offday/animals";
import { stickerSrc } from "@/data/offday/stickers";
import { loadPicture, type Picture } from "./canvas-kit";

/** Width and height on the 5-slide strip, in strip pixels. */
const CUTOUT: Record<string, { w: number; h: number }> = {
  voi: { w: 640, h: 635 },
  huou: { w: 690, h: 898 },
  hama: { w: 760, h: 359 },
  ngua: { w: 760, h: 464 },
};
const DRAWN = { w: 400, h: 400 };

export type AnimalArt = Picture & { id: string; size: { w: number; h: number }; photo: boolean };

export function hasAnimalArt(id: string): boolean {
  return !getEgg(id);
}

export async function loadAnimalArt(id: string): Promise<AnimalArt | null> {
  if (!hasAnimalArt(id)) return null;
  const size = CUTOUT[id];
  const pic = await loadPicture(size ? `/offday/wrap/s-${id}.webp` : stickerSrc(id));
  return pic ? { ...pic, id, size: size ?? DRAWN, photo: Boolean(size) } : null;
}
