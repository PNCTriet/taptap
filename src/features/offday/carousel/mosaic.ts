/** The result animal filled with the visitor's own photos, under Nhi's line drawing. */
import type { WrapScene } from "@/features/offday/carousel/scene";
import { getEgg } from "@/data/offday/animals";
import { drawCover, makeCanvas, type Picture } from "@/lib/offday/canvas-kit";

/** Side of the finished square, in pixels. */
export const MOSAIC = 960;
const CELLS = 8;

/** A square of the animal. `photo` is the place in `mosaicPhotos`. */
export type Cell = { x: number; y: number; size: number; photo: number };

/** One photo from each animal, in visit order. */
export const mosaicPhotos = (scene: Pick<WrapScene, "order" | "stops">): Picture[] =>
  scene.order.filter((id) => !getEgg(id)).flatMap((id) => scene.stops[id]?.live.photos[0] ?? []);

/** The squares that the animal's shape touches, on an 8 x 8 grid over the picture. */
export function cellsOf(shadow: Picture, photos: number): Cell[] {
  const made = makeCanvas(CELLS * 4, CELLS * 4);
  if (!made || !photos) return [];
  made.ctx.drawImage(shadow.el, 0, 0, CELLS * 4, CELLS * 4);
  const { data } = made.ctx.getImageData(0, 0, CELLS * 4, CELLS * 4);
  const cells: Cell[] = [];
  for (let row = 0; row < CELLS; row++)
    for (let col = 0; col < CELLS; col++) {
      let full = 0;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) full += data[((row * 4 + y) * CELLS * 4 + col * 4 + x) * 4 + 3]! > 90 ? 1 : 0;
      // Steps of 5 keep the same photo from sitting next to itself.
      if (full > 2) cells.push({ x: col / CELLS, y: row / CELLS, size: 1 / CELLS, photo: (col + row * 5) % photos });
    }
  return cells;
}

const made = new WeakMap<object, Map<string, Picture | null>>();

export function mosaicOf(scene: Pick<WrapScene, "order" | "stops" | "shadows" | "animals">, animal: string): Picture | null {
  const kept = made.get(scene.stops) ?? new Map<string, Picture | null>();
  made.set(scene.stops, kept);
  if (!kept.has(animal)) kept.set(animal, build(scene, animal));
  return kept.get(animal) ?? null;
}

function build(scene: Pick<WrapScene, "order" | "stops" | "shadows" | "animals">, animal: string): Picture | null {
  const shadow = scene.shadows[animal];
  const canvas = makeCanvas(MOSAIC, MOSAIC);
  if (!shadow || !canvas) return null;
  const { ctx } = canvas;
  const photos = mosaicPhotos(scene);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, MOSAIC, MOSAIC);
  for (const cell of cellsOf(shadow, photos.length)) {
    const side = cell.size * MOSAIC;
    drawCover(ctx, photos[cell.photo]!, cell.x * MOSAIC + 2, cell.y * MOSAIC + 2, side - 4, side - 4, 0.3);
  }
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(shadow.el, 0, 0, MOSAIC, MOSAIC);
  ctx.globalCompositeOperation = "source-over";
  const lines = scene.animals[animal];
  if (lines) {
    const k = Math.min(MOSAIC / lines.w, MOSAIC / lines.h);
    ctx.drawImage(lines.el, (MOSAIC - lines.w * k) / 2, (MOSAIC - lines.h * k) / 2, lines.w * k, lines.h * k);
  }
  return { el: canvas.canvas, w: MOSAIC, h: MOSAIC };
}
