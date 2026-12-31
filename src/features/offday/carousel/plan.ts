/** How a visit is laid out on the wrap: a cover, one to three photo slides, and the finish. */
import { hasAnimalArt } from "@/lib/offday/animal-art";

export const SLIDE_W = 1080;
export const SLIDE_H = 1350;
export const LOOP_S = 6;
export const FPS = 30;
const MID_MAX = 3;
/** Most photos on one slide. 3 x 6 holds all 12 enclosures and 6 hidden spots. */
const PER_SLIDE = 6;

export type SeamAnimal = { id: string; drawn: boolean };
export type WrapPlan = {
  slides: number;
  /** Station ids on each photo slide, in visit order. */
  mids: string[][];
  /** The animal standing across each join: seam i is between slide i and i + 1. */
  seams: (SeamAnimal | null)[];
};

export function planWrap(order: string[]): WrapPlan {
  const ids = order.slice(0, MID_MAX * PER_SLIDE);
  const count = Math.min(MID_MAX, ids.length);
  const mids: string[][] = [];
  for (let i = 0, from = 0; i < count; i++) {
    const take = Math.ceil((ids.length - from) / (count - i));
    mids.push(ids.slice(from, from + take));
    from += take;
  }
  const slides = count + 2;
  const animals = ids.filter(hasAnimalArt);
  const joins = slides - 1;
  const seams = Array.from({ length: joins }, (_, i): SeamAnimal | null => {
    if (!animals.length) return null;
    // More animals than joins: spread the picks over the visit. Fewer: the first ones come back as drawings.
    if (animals.length >= joins) return { id: animals[Math.round((i * (animals.length - 1)) / Math.max(1, joins - 1))]!, drawn: false };
    return i < animals.length ? { id: animals[i]!, drawn: false } : { id: animals[i % animals.length]!, drawn: true };
  });
  return { slides, mids, seams };
}

/** Counts up from 0 early in the loop, and shows the real number at both ends so the first frame works as a cover. */
export function countUp(t: number): number {
  if (t < 0.5 || t >= 2.3) return 1;
  const u = (t - 0.5) / 1.8;
  return 1 - Math.pow(1 - u, 3);
}
