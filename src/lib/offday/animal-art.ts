/** Nhi's line drawing of a stop, as a sticker: black lines, white inside, a white edge to lift it off the photo. */
import { getSpot } from "@/data/offday/animals";
import { loadPicture, makeCanvas, tinted, type Picture } from "./canvas-kit";

/** Cropped to the drawing. `night` is the same animal in the dark: black, with white lines. */
export type AnimalArt = Picture & { id: string; night: Picture };

/** The giraffe statue uses the giraffe. */
const DRAWN_AS: Record<string, string> = { tuonghuou: "huou" };
const SIDE = 800;
const EDGE = 9;

/** Around the inked part, with room for the white edge. */
function boxOf(ctx: CanvasRenderingContext2D) {
  const { data } = ctx.getImageData(0, 0, SIDE, SIDE);
  let [l, t, r, b] = [SIDE, SIDE, 0, 0];
  for (let y = 0; y < SIDE; y += 2)
    for (let x = 0; x < SIDE; x += 2) {
      if (data[(y * SIDE + x) * 4 + 3]! < 60) continue;
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
  return r > l ? { x: Math.max(0, l - 2), y: Math.max(0, t - 2), w: Math.min(SIDE, r + 4) - Math.max(0, l - 2), h: Math.min(SIDE, b + 4) - Math.max(0, t - 2) } : null;
}

/** The black lines alone, turned white. Some drawings also carry a white body, which must not turn into a white blob. */
function strokes(lines: Picture, k: number): HTMLCanvasElement | null {
  const made = makeCanvas(SIDE, SIDE);
  if (!made) return null;
  made.ctx.drawImage(lines.el, (SIDE - lines.w * k) / 2, (SIDE - lines.h * k) / 2, lines.w * k, lines.h * k);
  const data = made.ctx.getImageData(0, 0, SIDE, SIDE);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    px[i + 3] = (px[i + 3]! * (255 - px[i]!)) / 255;
    px[i] = px[i + 1] = px[i + 2] = 255;
  }
  made.ctx.putImageData(data, 0, 0);
  return made.canvas;
}

export async function loadAnimalArt(spotId: string): Promise<AnimalArt | null> {
  const id = getSpot(spotId)?.id;
  if (!id) return null;
  const name = DRAWN_AS[id] ?? id;
  const [lines, shadow] = await Promise.all([loadPicture(`/offday/wrap/thu/${name}.svg`), loadPicture(`/offday/wrap/thu/${name}-bong.webp`)]);
  if (!lines || !shadow) return null;
  const room = SIDE - EDGE * 2;
  const k = Math.min(room / lines.w, room / lines.h);
  const compose = (body: string, ink: boolean, edge: number): HTMLCanvasElement | null => {
    const made = makeCanvas(SIDE, SIDE);
    if (!made) return null;
    const fill = tinted(shadow, body).el;
    for (let i = 0; i < (edge ? 12 : 1); i++) {
      const turn = (i * Math.PI) / 6;
      made.ctx.drawImage(fill, EDGE + Math.cos(turn) * edge, EDGE + Math.sin(turn) * edge, room, room);
    }
    if (ink) {
      const drawn = strokes(lines, k);
      if (drawn) made.ctx.drawImage(drawn, 0, 0);
    } else made.ctx.drawImage(lines.el, (SIDE - lines.w * k) / 2, (SIDE - lines.h * k) / 2, lines.w * k, lines.h * k);
    return made.canvas;
  };
  const day = compose("#fff", false, EDGE);
  const night = compose("#0c0c0f", true, 0);
  const box = day && boxOf(day.getContext("2d")!);
  if (!day || !night || !box) return null;
  const cut = (from: HTMLCanvasElement): Picture | null => {
    const made = makeCanvas(box.w, box.h);
    made?.ctx.drawImage(from, -box.x, -box.y);
    return made && { el: made.canvas, w: box.w, h: box.h };
  };
  const [a, b] = [cut(day), cut(night)];
  return a && b ? { ...a, id, night: b } : null;
}
