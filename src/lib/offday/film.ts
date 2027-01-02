/**
 * Film looks for the instant print, developed on the phone. The viewfinder and the saved photo use the same code.
 * Each look is a tone curve, a tint for shadows and highlights, its own greens (the zoo is mostly leaves), grain,
 * and light that bleeds red around bright spots. Skin keeps most of its own colour in every look.
 */
import { makeCanvas } from "./canvas-kit";

type Rgb = [number, number, number];
type Film = {
  id: string;
  name: { en: string; vi: string };
  /** Brightness at black, dark, middle, light and white, 0 to 255. */
  tone: [number, number, number, number, number];
  sat: number;
  shadow: Rgb;
  light: Rgb;
  /** How far leaves move per unit of greenness. */
  green: Rgb;
  /** Channel weights of a black and white film. */
  mono?: Rgb;
  grain: number;
  halo: number;
  /** Darkening at the corners. */
  edge: number;
  /** Extra light in the middle, like a flash close to the face. */
  flash?: number;
};

export const FILMS: Film[] = [
  { id: "nang", name: { vi: "nắng sớm", en: "early sun" }, tone: [34, 92, 158, 214, 248], sat: 0.86, shadow: [10, 4, -2], light: [13, 4, -15], green: [0.46, 0, -0.1], grain: 0.055, halo: 0.3, edge: 0.06 },
  { id: "cho", name: { vi: "chợ trưa", en: "noon market" }, tone: [12, 60, 136, 210, 250], sat: 1.22, shadow: [-22, 10, 12], light: [-4, 8, -4], green: [-0.42, -0.02, 0.3], grain: 0.06, halo: 0.1, edge: 0.14 },
  { id: "chop", name: { vi: "nháy flash", en: "point and flash" }, tone: [0, 30, 122, 226, 255], sat: 1.1, shadow: [-4, -2, 20], light: [-6, 0, 12], green: [-0.1, -0.22, 0.0], grain: 0.04, halo: 0, edge: 0.72, flash: 0.42 },
  { id: "den", name: { vi: "trắng đen", en: "black and white" }, tone: [6, 44, 130, 214, 252], sat: 0, shadow: [0, 0, 0], light: [0, 0, 0], green: [0, 0, 0], mono: [0.46, 0.42, 0.12], grain: 0.1, halo: 0.12, edge: 0.24 },
];
/** Opens at the eighth animal. */
export const RARE_FILM: Film = { id: "dem", name: { vi: "đêm sở thú", en: "zoo at night" }, tone: [8, 34, 92, 178, 248], sat: 0.96, shadow: [-22, 6, 38], light: [26, -2, -20], green: [-0.42, -0.3, 0.3], grain: 0.08, halo: 1, edge: 0.45 };

const ALL = [...FILMS, RARE_FILM];
export const filmOf = (id: string | null | undefined): Film | null => ALL.find((film) => film.id === id) ?? null;

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** A smooth curve through the five tones that never turns back on itself. */
export function toneCurve(tone: Film["tone"]): Float32Array {
  const step = 63.75;
  const d = [1, 2, 3, 4].map((i) => (tone[i]! - tone[i - 1]!) / step);
  const m = [d[0]!, ...[1, 2, 3].map((i) => (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]! || 1)), d[3]!];
  return Float32Array.from({ length: 256 }, (_, v) => {
    const i = Math.min(3, Math.floor(v / step));
    const u = v / step - i;
    const [a, b] = [tone[i]!, tone[i + 1]!];
    return (2 * u ** 3 - 3 * u ** 2 + 1) * a + (u ** 3 - 2 * u ** 2 + u) * step * m[i]! + (-2 * u ** 3 + 3 * u ** 2) * b + (u ** 3 - u ** 2) * step * m[i + 1]!;
  });
}

const curves = new Map<string, Float32Array>();
const curveOf = (film: Film) => curves.get(film.id) ?? curves.set(film.id, toneCurve(film.tone)).get(film.id)!;

/** 1 for the colours of skin, light to dark, 0 for everything else. */
export function skinness(r: number, g: number, b: number): number {
  const spread = r - b;
  if (r <= g || g < b * 0.94 || spread < 12) return 0;
  const hue = (g - b) / spread;
  const sat = spread / r;
  return clamp((hue + 0.05) / 0.2) * clamp((0.82 - hue) / 0.17) * clamp((0.78 - sat) / 0.2) * clamp((r - 45) / 45);
}

/** Colours only, in place. Exported for tests. */
export function developPixels(px: Uint8ClampedArray, film: Film) {
  const curve = curveOf(film);
  const [sr, sg, sb] = film.shadow;
  const [lr, lg, lb] = film.light;
  const [gr, gg, gb] = film.green;
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i]!, px[i + 1]!, px[i + 2]!];
    if (film.mono) {
      const v = curve[Math.min(255, (r * film.mono[0] + g * film.mono[1] + b * film.mono[2]) | 0)]!;
      px[i] = px[i + 1] = px[i + 2] = v;
      continue;
    }
    const skin = skinness(r, g, b);
    const keep = 1 - skin * 0.8;
    const leaf = Math.max(0, g - Math.max(r * 0.94, b));
    let [cr, cg, cb] = [curve[r]!, curve[g]!, curve[b]!];
    if (skin) {
      // A steep curve pushes skin towards orange; half of it goes by brightness alone.
      const y0 = Math.max(1, (r * 0.299 + g * 0.587 + b * 0.114) | 0);
      const [k, half] = [curve[y0]! / y0, skin * 0.5];
      cr += (r * k - cr) * half;
      cg += (g * k - cg) * half;
      cb += (b * k - cb) * half;
    }
    const y = cr * 0.299 + cg * 0.587 + cb * 0.114;
    const light = (y / 255) ** 2;
    const dark = (1 - y / 255) ** 2;
    const sat = 1 + (film.sat - 1) * keep;
    // A little light on faces: phone cameras expose for the leaves behind them.
    const lift = skin * 7;
    px[i] = y + (cr - y) * sat + (sr * dark + lr * light) * keep + leaf * gr + lift;
    px[i + 1] = y + (cg - y) * sat + (sg * dark + lg * light) * keep + leaf * gg + lift * 0.9;
    px[i + 2] = y + (cb - y) * sat + (sb * dark + lb * light) * keep + leaf * gb + lift * 0.8;
  }
}

let grainTile: HTMLCanvasElement | null = null;
function grain(): HTMLCanvasElement | null {
  if (grainTile) return grainTile;
  const fine = makeCanvas(256, 256);
  const made = makeCanvas(512, 512);
  if (!fine || !made) return null;
  const data = fine.ctx.createImageData(256, 256);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 150;
    data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
    data.data[i + 3] = 255;
  }
  fine.ctx.putImageData(data, 0, 0);
  // Twice as large: clumps survive when the photo is shown small.
  made.ctx.drawImage(fine.canvas, 0, 0, 512, 512);
  made.ctx.globalAlpha = 0.5;
  made.ctx.drawImage(fine.canvas, 0, 0);
  made.ctx.drawImage(fine.canvas, 256, 256);
  return (grainTile = made.canvas);
}

const spare: ReturnType<typeof makeCanvas>[] = [];
/** The viewfinder develops many frames a second, so the small canvases are kept. */
function scratch(slot: number, w: number, h: number) {
  const [sw, sh] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
  const kept = spare[slot];
  if (kept?.canvas.width === sw && kept.canvas.height === sh) return kept;
  return (spare[slot] = makeCanvas(sw, sh));
}

/** Bright spots, red and blurred, laid over the photo as light. */
function halation(ctx: CanvasRenderingContext2D, w: number, h: number, film: Film) {
  const amount = film.halo;
  const small = scratch(0, w / 8, h / 8);
  const tiny = scratch(1, w / 28, h / 28);
  if (!small || !tiny) return;
  const [sw, sh] = [small.canvas.width, small.canvas.height];
  small.ctx.drawImage(ctx.canvas, 0, 0, sw, sh);
  const data = small.ctx.getImageData(0, 0, sw, sh);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const over = clamp((px[i]! * 0.4 + px[i + 1]! * 0.45 + px[i + 2]! * 0.15 - film.tone[3]) / 45);
    px[i] = 255 * over;
    px[i + 1] = 72 * over;
    px[i + 2] = 34 * over;
  }
  small.ctx.putImageData(data, 0, 0);
  tiny.ctx.imageSmoothingQuality = "high";
  tiny.ctx.drawImage(small.canvas, 0, 0, tiny.canvas.width, tiny.canvas.height);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.imageSmoothingQuality = "high";
  ctx.globalAlpha = amount;
  ctx.drawImage(tiny.canvas, 0, 0, w, h);
  ctx.globalAlpha = amount * 0.35;
  ctx.drawImage(small.canvas, 0, 0, w, h);
  ctx.restore();
}

/** Turns what is on the canvas into the film's photo. */
export function develop(ctx: CanvasRenderingContext2D, film: Film) {
  const { width: w, height: h } = ctx.canvas;
  if (film.flash) {
    const glow = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, h * 0.55);
    glow.addColorStop(0, `rgba(255,255,255,${film.flash})`);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  const data = ctx.getImageData(0, 0, w, h);
  developPixels(data.data, film);
  ctx.putImageData(data, 0, 0);
  if (film.halo) halation(ctx, w, h, film);
  ctx.save();
  const edge = ctx.createRadialGradient(w / 2, h * 0.48, h * 0.3, w / 2, h * 0.5, h * 0.78);
  edge.addColorStop(0, "rgba(0,0,0,0)");
  edge.addColorStop(1, `rgba(0,0,0,${film.edge})`);
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  const tile = grain();
  if (tile) {
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = Math.min(1, film.grain * 2.2);
    const size = 512 * Math.max(0.6, w / 1080);
    const [ox, oy] = [Math.random() * size, Math.random() * size];
    for (let x = -ox; x < w; x += size) for (let y = -oy; y < h; y += size) ctx.drawImage(tile, x, y, size, size);
  }
  ctx.restore();
}

/** Lit bars of each digit: top, top left, top right, middle, bottom left, bottom right, bottom. */
const DIGITS = ["1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011"];

/** The date in the corner, as a compact camera burns it in: '27 1 3. */
export function stampDate(ctx: CanvasRenderingContext2D, at: Date, film: Film | null) {
  const { width: w, height: h } = ctx.canvas;
  const size = w * 0.042;
  const text = `'${String(at.getFullYear()).slice(2)} ${at.getMonth() + 1} ${at.getDate()}`;
  const step = size * 0.78;
  const wide = [...text].reduce((sum, c) => sum + (c === " " ? step * 0.7 : c === "'" ? step * 0.4 : step), 0);
  let x = w * 0.94 - wide;
  const y = h * 0.94 - size;
  ctx.save();
  ctx.strokeStyle = film?.mono ? "#f4f4f0" : "#ff4a2a";
  ctx.shadowColor = film?.mono ? "rgba(255,255,255,0.6)" : "rgba(255,50,20,0.9)";
  ctx.shadowBlur = size * 0.35;
  ctx.lineWidth = size * 0.13;
  ctx.lineCap = "round";
  const bar = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x + x1 * size, y + y1 * size);
    ctx.lineTo(x + x2 * size, y + y2 * size);
    ctx.stroke();
  };
  for (const c of text) {
    if (c === " ") x += step * 0.7;
    else if (c === "'") {
      bar(0.12, 0.02, 0.08, 0.24);
      x += step * 0.4;
    } else {
      const on = DIGITS[Number(c)]!;
      const [l, r] = [0.06, 0.54];
      const bars: [number, number, number, number][] = [[l + 0.08, 0, r - 0.08, 0], [l, 0.09, l, 0.41], [r, 0.09, r, 0.41], [l + 0.08, 0.5, r - 0.08, 0.5], [l, 0.59, l, 0.91], [r, 0.59, r, 0.91], [l + 0.08, 1, r - 0.08, 1]];
      bars.forEach((one, i) => on[i] === "1" && bar(...one));
      x += step;
    }
  }
  ctx.restore();
}

const KEY = "taptap_offday_film_v1";
export type FilmChoice = { film: string | null; stamp: boolean };

/** What the visitor picked last. A new phone starts on the first film. */
export function loadFilmChoice(): FilmChoice {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<FilmChoice> | null;
    if (kept) return { film: filmOf(kept.film)?.id ?? null, stamp: kept.stamp === true };
  } catch {}
  return { film: FILMS[0]!.id, stamp: false };
}

export function saveFilmChoice(choice: FilmChoice) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {}
}
