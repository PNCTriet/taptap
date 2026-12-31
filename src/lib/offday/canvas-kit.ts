/** Small canvas helpers shared by the photo templates and the wrap carousel. */
export const WRAP_YELLOW = "#fffb78";
export const WRAP_INK = "#000000";
export const HAND_FONT = '"Offday Hand", "Quicksand", system-ui, sans-serif';

/** Anything canvas can draw, with its size (video frames and offscreen canvases have no naturalWidth). */
export type Picture = { el: CanvasImageSource; w: number; h: number };

export function loadPicture(src: string): Promise<Picture | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ el: img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

let fontReady: Promise<void> | null = null;
/** Loads the hand-drawn font once. Canvas falls back to Quicksand if it fails. */
export function loadHandFont(): Promise<void> {
  fontReady ??= (async () => {
    try {
      const face = new FontFace("Offday Hand", "url(/offday/wrap/DFVN-Excalifont.woff2)");
      document.fonts.add(await face.load());
    } catch {
      fontReady = null;
    }
  })();
  return fontReady;
}

export function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  const ctx = canvas.getContext("2d");
  return ctx ? { canvas, ctx } : null;
}

/** The same shape in one flat colour: black line art and the logo on a black page. */
export function tinted(pic: Picture, color: string): Picture {
  const made = makeCanvas(pic.w, pic.h);
  if (!made) return pic;
  made.ctx.drawImage(pic.el, 0, 0, pic.w, pic.h);
  made.ctx.globalCompositeOperation = "source-in";
  made.ctx.fillStyle = color;
  made.ctx.fillRect(0, 0, pic.w, pic.h);
  return { el: made.canvas, w: pic.w, h: pic.h };
}

/** object-fit: cover, with `fy` choosing how high in the picture to look (faces sit above the middle). */
export function drawCover(ctx: CanvasRenderingContext2D, pic: Picture, x: number, y: number, w: number, h: number, fy = 0.35) {
  const k = Math.max(w / pic.w, h / pic.h);
  const sw = w / k;
  const sh = h / k;
  ctx.drawImage(pic.el, (pic.w - sw) / 2, (pic.h - sh) * fy, sw, sh, x, y, w, h);
}

/** Rounded box with slightly uneven corners, like a hand-drawn one. */
export function wobblyBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const [a, b, c, d] = [r, r * 0.82, r * 1.12, r * 0.88];
  const bow = Math.min(3, r / 10);
  ctx.beginPath();
  ctx.moveTo(x + a, y);
  ctx.quadraticCurveTo(x + w / 2, y - bow, x + w - b, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + b);
  ctx.quadraticCurveTo(x + w + bow, y + h / 2, x + w, y + h - c);
  ctx.quadraticCurveTo(x + w, y + h, x + w - c, y + h);
  ctx.quadraticCurveTo(x + w / 2, y + h + bow, x + d, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - d);
  ctx.quadraticCurveTo(x - bow, y + h / 2, x, y + a);
  ctx.quadraticCurveTo(x, y, x + a, y);
  ctx.closePath();
}

export function handText(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  opts: { align?: CanvasTextAlign; color?: string; max?: number } = {}
) {
  let px = size;
  ctx.font = `400 ${px}px ${HAND_FONT}`;
  const wide = ctx.measureText(value).width;
  if (opts.max && wide > opts.max) {
    px = (size * opts.max) / wide;
    ctx.font = `400 ${px}px ${HAND_FONT}`;
  }
  ctx.fillStyle = opts.color ?? WRAP_INK;
  ctx.textAlign = opts.align ?? "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(value, x, y);
}

/** Stop-motion wobble: three held poses, 4 a second. Loops cleanly every 0.75 s. */
export function boil(t: number, seed = 0): number {
  return [0, 0.7, -0.6][(Math.floor(t * 4 + 1e-6) + seed) % 3]!;
}

export function clock(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function dayMonth(date: Date): string {
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}`;
}
