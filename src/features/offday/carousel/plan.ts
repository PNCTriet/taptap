/**
 * How a visit is laid out. The wrap: a cover, one to four photo slides, the numbers, a remark, and the result; never under five.
 * The album, open earlier on the walk: a cover, the photo slides, and a last slide that keeps the result secret.
 */
export const SLIDE_W = 1080;
export const SLIDE_H = 1350;
export const LOOP_S = 6;
/** Where in the loop the slide is empty and about to be made again. */
export const ERASED_S = 0.75;
export const FPS = 30;
const MID_MAX = 4;

export type WrapPlan = {
  album: boolean;
  /** The album after the eighth stop: white writing on black, with the two finalists on the last slide. */
  dark: boolean;
  slides: number;
  /** Station ids on the cover. The first one is the cover photo. */
  cover: string[];
  /** Station ids on each photo slide, in visit order. One is empty when a single stop is all there is. */
  mids: string[][];
};

/** Every stop is shown large once: on the cover, or on a photo slide. 18 stops make 8 slides. */
export function planWrap(order: string[], coverId?: string | null, album = false, dark = false): WrapPlan {
  const at = Math.max(0, order.indexOf(coverId ?? ""));
  const onCover = Math.min(order.length, order.length > 4 ? 3 : order.length > 3 ? 2 : 1);
  const cover = Array.from({ length: onCover }, (_, i) => order[(at + i) % order.length]!);
  const rest = order.filter((id) => !cover.includes(id));
  const count = Math.max(1, Math.min(MID_MAX, Math.ceil(rest.length / 3)));
  const mids: string[][] = [];
  for (let i = 0, from = 0; i < count; i++) {
    const take = Math.ceil((rest.length - from) / (count - i));
    mids.push(rest.slice(from, from + take));
    from += take;
  }
  return { album, dark, slides: count + (album ? 2 : 4), cover, mids };
}

/** Up to five stops, spread over the whole visit. */
export function stackOf(order: string[]): string[] {
  if (order.length <= 5) return order;
  return Array.from({ length: 5 }, (_, i) => order[Math.round((i * (order.length - 1)) / 4)]!);
}
