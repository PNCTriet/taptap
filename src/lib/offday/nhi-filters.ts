/**
 * Nhi's 3-step Off Day camera filters (from 17/12/2026 meeting design mockups).
 *
 * 5 filter styles across 3 families:
 *  1. Overlay      — `flower`        : hand-drawn white flowers on curved stems over photo
 *  2. Frame        — `polaroid`      : white hand-drawn Polaroid border + caption below
 *                    `animal-frame`  : thick white border with line-art animal doodles + time + name
 *  3. Yellow Split — `split-caption` : 50/50 yellow top (photo-cutout animals with outline/spots + time + caption)
 *                                      + photo bottom (yellow-outlined animals)
 *                    `split-solid`   : 50/50 yellow top (solid photo-cutout silhouettes)
 *                                      + photo bottom (solid yellow silhouettes)
 */

export type NhiFilterId =
  | "flower"
  | "polaroid"
  | "animal-frame"
  | "split-caption"
  | "split-solid";

export interface NhiFilterMeta {
  id: NhiFilterId;
  label: string;
  hasCaption: boolean;
  family: "overlay" | "frame" | "split";
}

export const NHI_FILTERS: readonly NhiFilterMeta[] = [
  { id: "flower", label: "Hoa doodle", hasCaption: false, family: "overlay" },
  { id: "polaroid", label: "Polaroid", hasCaption: true, family: "frame" },
  { id: "animal-frame", label: "Viền thú", hasCaption: true, family: "frame" },
  { id: "split-caption", label: "Split chữ", hasCaption: true, family: "split" },
  { id: "split-solid", label: "Split bóng", hasCaption: false, family: "split" },
];

export const NHI_FILTER_IDS: readonly NhiFilterId[] = NHI_FILTERS.map((f) => f.id);

export function isNhiFilterId(value: string | undefined | null): value is NhiFilterId {
  return Boolean(value && (NHI_FILTER_IDS as readonly string[]).includes(value));
}

export interface NhiRenderOptions {
  filterId: NhiFilterId;
  animalId: string;
  animalNameVi: string;
  /** 0.15 .. 1.0 — controls number/density of scattered icons */
  density: number;
  /** Deterministic layout seed (changed by the dice button) */
  seed: number;
  /** Custom caption text (falls back to fun default per animal) */
  caption?: string;
  /** Optional HH:MM timestamp override */
  timeText?: string;
  /** Output width in px (height is 4:3 portrait = w * 4/3) */
  width?: number;
  /** Optional person cutout PNG data URL — drawn ABOVE flowers for depth effect */
  personCutoutUrl?: string | null;
}

const YELLOW = "#F9F37B";
const INK = "#181818";
const PAPER = "#FFFFFF";

const DEFAULT_CAPTIONS: Record<string, string> = {
  huou: "Hữu duyên gặp hươu cao cổ",
  nai: "Nai vàng ngơ ngác",
  voi: "Gặp cụ voi chụp vội kiểu ảnh",
  tegiac: "Chào bạn tê giác mê bắp",
  ngua: "Đen trắng nhưng không nhạt",
  dadieu: "Chạy nhanh như đà điểu",
  hama: "Miệng to nhưng đáng yêu",
  vuontrang: "Lơ lửng trên cành cây",
  gaumeo: "Bắt quả tang gấu mèo",
  linhduong: "Nhẹ nhàng như linh dương",
  kyda: "Chilling giữa nắng trưa",
  nhim: "Xù lông nhưng vẫn thương",
};

export function defaultCaptionFor(animalId: string, animalNameVi: string, filterId: NhiFilterId): string {
  if (filterId === "animal-frame") return animalNameVi;
  return DEFAULT_CAPTIONS[animalId] ?? `Hữu duyên gặp ${animalNameVi.toLowerCase()}`;
}

export function formatTimeHHMM(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 100000) + 1;
}

export function pickRandomFilter(current?: NhiFilterId): NhiFilterId {
  const pool = current ? NHI_FILTER_IDS.filter((id) => id !== current) : NHI_FILTER_IDS;
  return pool[Math.floor(Math.random() * pool.length)] ?? "flower";
}

/** Deterministic PRNG so moving the density slider keeps existing icons stable. */
function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Organic hand-drawn rounded rectangle path (matches Nhi's slightly wobbly frames). */
export function handDrawnRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  wobble = 6,
  seed = 7
) {
  const rr = Math.min(r, w * 0.42, h * 0.42);
  const rng = makeRng(seed);
  const j = (amt: number) => (rng() - 0.5) * amt;

  ctx.beginPath();
  ctx.moveTo(x + rr + j(wobble * 0.5), y + j(wobble));
  // top edge
  ctx.quadraticCurveTo(x + w * 0.5, y + j(wobble * 1.4), x + w - rr + j(wobble * 0.5), y + j(wobble));
  // top-right corner
  ctx.quadraticCurveTo(x + w + j(wobble * 0.6), y + j(wobble * 0.6), x + w + j(wobble), y + rr + j(wobble * 0.5));
  // right edge
  ctx.quadraticCurveTo(x + w + j(wobble * 1.5), y + h * 0.5, x + w + j(wobble), y + h - rr + j(wobble * 0.5));
  // bottom-right corner
  ctx.quadraticCurveTo(x + w + j(wobble * 0.6), y + h + j(wobble * 0.6), x + w - rr + j(wobble * 0.5), y + h + j(wobble));
  // bottom edge
  ctx.quadraticCurveTo(x + w * 0.5, y + h + j(wobble * 1.4), x + rr + j(wobble * 0.5), y + h + j(wobble));
  // bottom-left corner
  ctx.quadraticCurveTo(x + j(wobble * 0.6), y + h + j(wobble * 0.6), x + j(wobble), y + h - rr + j(wobble * 0.5));
  // left edge
  ctx.quadraticCurveTo(x + j(wobble * 1.5), y + h * 0.5, x + j(wobble), y + rr + j(wobble * 0.5));
  // top-left corner
  ctx.quadraticCurveTo(x + j(wobble * 0.6), y + j(wobble * 0.6), x + rr + j(wobble * 0.5), y + j(wobble));
  ctx.closePath();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  biasY = 0.35
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) * biasY;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

/** Draw Nhi's cute white hand-drawn flower on a curved stem. */
function drawFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  withStem: boolean,
  stemCurve: number,
  stemLen: number,
  strokeWidth: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (withStem) {
    ctx.beginPath();
    ctx.moveTo(0, size * 0.38);
    ctx.quadraticCurveTo(stemCurve * size, size * 0.38 + stemLen * 0.5, stemCurve * size * 0.45, size * 0.38 + stemLen);
    ctx.stroke();
  }

  // 5 organic rounded petals
  const petals = 5;
  ctx.beginPath();
  for (let i = 0; i < petals; i++) {
    const a1 = (i / petals) * Math.PI * 2 - Math.PI / 2;
    const aMid = a1 + Math.PI / petals;
    const a2 = ((i + 1) / petals) * Math.PI * 2 - Math.PI / 2;
    const rOuter = size * (0.9 + ((i % 2) * 0.08));
    const rInner = size * 0.34;
    const x1 = Math.cos(a1) * rInner;
    const y1 = Math.sin(a1) * rInner;
    const cx1 = Math.cos(a1 - 0.14) * rOuter * 1.1;
    const cy1 = Math.sin(a1 - 0.14) * rOuter * 1.1;
    const mx = Math.cos(aMid) * rOuter;
    const my = Math.sin(aMid) * rOuter;
    const cx2 = Math.cos(a2 + 0.14) * rOuter * 1.1;
    const cy2 = Math.sin(a2 + 0.14) * rOuter * 1.1;
    const x2 = Math.cos(a2) * rInner;
    const y2 = Math.sin(a2) * rInner;
    if (i === 0) ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx1, cy1, mx, my);
    ctx.quadraticCurveTo(cx2, cy2, x2, y2);
  }
  ctx.closePath();
  ctx.stroke();

  // small open center circle
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Simple hand-drawn animal silhouettes in a normalized 100×100 box.
 * Returned as SVG path strings so they work identically for:
 *  - black line-art borders (Image 2: Nai vàng)
 *  - photo-cutout masks (Images 5 & 6: Hươu cao cổ)
 *  - yellow outline/solid stamps over the photo
 */
function animalSilhouettePath(animalId: string): { body: string; details?: string[]; spots?: Array<[number, number, number]> } {
  switch (animalId) {
    case "huou":
      return {
        body:
          "M24 14 L20 6 L25 12 L28 11 L30 5 L30 12 C34 12 36 14 35 17 C34 20 31 20 29 20 " +
          "L38 48 C48 47 64 47 72 52 C76 55 78 60 76 64 L78 82 L73 82 L70 65 L64 65 L63 82 L58 82 L59 64 " +
          "C52 64 45 64 40 62 L38 82 L33 82 L35 60 L30 60 L26 82 L21 82 L27 56 C26 52 26 48 28 45 L21 20 " +
          "C18 19 16 18 15 16 C15 14 19 13 24 14 Z",
        details: ["M76 54 C81 60 82 68 83 74", "M26 17 L26 17.5"],
        spots: [
          [40, 52, 2.5],
          [48, 54, 2.8],
          [56, 52, 2.4],
          [64, 56, 2.6],
          [32, 34, 2.2],
          [34, 42, 2.0],
          [46, 60, 2.1],
        ],
      };
    case "voi":
      return {
        body:
          "M18 46 C18 32 28 24 44 26 C52 27 58 24 66 26 C77 28 83 37 82 50 " +
          "L80 68 L74 68 L73 56 L66 56 L66 76 L58 76 L57 60 L40 60 L39 76 L31 76 L31 58 " +
          "C24 58 20 55 18 52 C15 58 14 66 19 72 C12 72 8 64 11 54 C13 48 15 47 18 46 Z",
        details: ["M36 30 C44 28 49 35 47 45 C45 52 38 54 34 48", "M24 38 L24 38.5"],
      };
    case "tegiac":
      return {
        body:
          "M12 46 L17 34 L20 42 C24 36 30 34 38 35 C48 28 66 29 76 38 C82 43 84 52 82 58 " +
          "L80 76 L72 76 L71 62 L62 62 L62 76 L54 76 L54 62 L38 62 L38 76 L30 76 L30 60 " +
          "C20 58 12 54 12 46 Z",
        details: ["M24 44 L24 44.5", "M42 36 L40 54", "M62 36 L60 54"],
      };
    case "ngua":
      return {
        body:
          "M22 28 L24 18 L28 24 C34 22 40 24 42 30 L42 40 C52 38 68 38 76 44 C82 49 84 58 80 64 " +
          "L78 82 L73 82 L72 64 L66 64 L66 82 L61 82 L60 63 L42 63 L40 82 L35 82 L35 61 " +
          "L28 82 L23 82 L27 56 L22 40 C17 38 14 35 15 31 C16 28 19 27 22 28 Z",
        details: ["M48 40 L48 56", "M56 39 L56 58", "M64 41 L64 56", "M72 44 L72 56", "M32 30 L38 34"],
      };
    case "hama":
      return {
        body:
          "M16 48 C14 38 22 32 34 33 C42 26 64 26 76 34 C84 39 86 50 82 58 " +
          "L80 76 L72 76 L71 64 L62 64 L62 76 L54 76 L54 64 L40 64 L40 76 L32 76 L32 62 " +
          "C22 61 17 56 16 48 Z",
        details: ["M22 48 C28 50 32 48 34 45", "M29 38 L29 38.5", "M22 41 L22 41.5"],
      };
    case "dadieu":
      return {
        body:
          "M30 16 C32 10 40 10 42 16 C42 20 39 22 36 22 L38 46 C48 42 64 44 70 52 C74 58 72 68 62 70 " +
          "L58 70 L58 88 L53 88 L53 70 L46 70 L40 88 L35 88 L42 68 C34 64 31 56 32 48 L31 22 " +
          "C27 21 25 19 25 17 C25 16 28 15 30 16 Z",
        details: ["M36 16 L36 16.5"],
      };
    case "nhim":
      return {
        body:
          "M18 58 C18 46 28 38 42 36 L44 26 L50 34 L56 24 L62 34 L70 28 L72 38 L82 38 L78 48 " +
          "L86 54 L78 62 C74 68 66 72 56 72 L52 78 L46 78 L44 72 L34 72 L32 78 L26 78 L26 68 " +
          "C21 66 18 62 18 58 Z",
        details: ["M28 52 L28 52.5"],
      };
    case "kyda":
      return {
        body:
          "M10 58 C22 50 36 46 50 48 C62 46 72 44 82 48 C88 50 90 54 84 56 C76 58 68 58 62 58 " +
          "L68 72 L62 72 L56 59 L42 59 L38 72 L32 72 L36 58 C24 60 16 64 10 66 C6 66 6 60 10 58 Z",
        details: ["M76 50 L76 50.5"],
      };
    case "gaumeo":
      return {
        body:
          "M24 38 L22 26 L30 32 C36 29 44 29 50 32 L58 26 L56 38 C64 42 74 44 82 52 C86 58 84 68 74 68 " +
          "L66 68 L64 80 L58 80 L58 68 L42 68 L40 80 L34 80 L34 66 C26 62 20 52 24 38 Z",
        details: ["M34 42 L34 42.5", "M46 42 L46 42.5"],
      };
    case "vuontrang":
      return {
        body:
          "M44 22 C44 12 58 12 58 22 C58 28 54 32 51 34 L58 46 L76 26 L82 31 L62 54 L60 72 " +
          "L66 86 L58 86 L52 72 L46 72 L42 86 L34 86 L40 70 L38 54 L20 32 L26 27 L44 46 L48 34 " +
          "C45 32 44 28 44 22 Z",
        details: ["M48 20 L48 20.5", "M54 20 L54 20.5"],
      };
    case "linhduong":
    case "nai":
    default:
      // Graceful deer / golden stag silhouette matching Nhi's Image 2 ("Nai vàng")
      return {
        body:
          "M28 24 L18 10 L21 9 L26 16 L24 8 L27 8 L30 18 L34 10 L37 11 L34 19 L40 13 L42 15 L36 24 " +
          "C40 26 42 30 40 34 C38 38 34 38 32 39 L40 50 C52 48 66 50 74 56 C78 59 80 65 78 68 " +
          "L80 86 L75 86 L72 68 L66 68 L65 86 L60 86 L61 66 C53 66 46 66 40 64 L39 86 L34 86 L35 62 " +
          "L29 62 L27 86 L22 86 L26 56 L24 38 C18 36 14 34 15 30 C16 26 22 25 28 24 Z",
        details: ["M30 30 L30 30.5"],
      };
  }
}

function drawAnimalLineArt(
  ctx: CanvasRenderingContext2D,
  animalId: string,
  cx: number,
  cy: number,
  size: number,
  rot: number,
  strokeColor = INK,
  lineWidth = 3.2,
  fillColor?: string
) {
  const shape = animalSilhouettePath(animalId);
  const path = new Path2D(shape.body);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(size / 100, size / 100);
  ctx.translate(-50, -50);
  if (fillColor) {
    ctx.fillStyle = fillColor;
    ctx.fill(path);
  }
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = lineWidth * (100 / Math.max(24, size));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(path);
  if (shape.details) {
    for (const d of shape.details) ctx.stroke(new Path2D(d));
  }
  if (shape.spots && strokeColor === INK) {
    ctx.fillStyle = strokeColor;
    for (const [sx, sy, sr] of shape.spots) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draw an animal silhouette filled with a cropped piece of the captured photo
 * (used in Nhi's Image 5 & Image 6 yellow split headers).
 */
function drawAnimalPhotoCutout(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  animalId: string,
  cx: number,
  cy: number,
  size: number,
  rot: number,
  cropU: number,
  cropV: number,
  options: { withOutline: boolean; withSpots: boolean }
) {
  const shape = animalSilhouettePath(animalId);
  const path = new Path2D(shape.body);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(size / 100, size / 100);
  ctx.translate(-50, -50);

  ctx.save();
  ctx.clip(path);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  // Grab a lively square-ish swatch from the photo
  const swatch = Math.min(iw, ih) * 0.42;
  const sx = Math.max(0, Math.min(iw - swatch, cropU * (iw - swatch)));
  const sy = Math.max(0, Math.min(ih - swatch, cropV * (ih - swatch)));
  ctx.drawImage(img, sx, sy, swatch, swatch, 0, 0, 100, 100);
  ctx.restore();

  if (options.withSpots && shape.spots) {
    ctx.fillStyle = "rgba(24,24,24,0.85)";
    for (const [sx, sy, sr] of shape.spots) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (options.withOutline) {
    ctx.strokeStyle = YELLOW;
    ctx.lineWidth = 4.2 * (100 / Math.max(24, size));
    ctx.lineJoin = "round";
    ctx.stroke(path);

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9 * (100 / Math.max(24, size));
    ctx.lineJoin = "round";
    ctx.stroke(path);
  }
  ctx.restore();
}

function drawCaptionLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number,
  color = INK
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `700 ${fontSize}px "Be Vietnam Pro", "Quicksand", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, cx, y + i * lineHeight));
  ctx.restore();
}

export async function renderNhiFilter(photoSrc: string, opts: NhiRenderOptions): Promise<string> {
  const img = await loadImg(photoSrc);
  if (!img) return photoSrc;

  const w = opts.width ?? 1080;
  const h = Math.round((w * 4) / 3); // 3:4 portrait (1080×1440)
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return photoSrc;

  const density = Math.max(0.15, Math.min(1, opts.density));
  const rng = makeRng(opts.seed);
  const timeText = opts.timeText ?? formatTimeHHMM();
  const caption = (opts.caption ?? defaultCaptionFor(opts.animalId, opts.animalNameVi, opts.filterId)).trim();

  // Soft white canvas background for framed styles
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);

  if (opts.filterId === "flower") {
    // Image 3: Full organic rounded frame with white hand-drawn flowers over the photo.
    const pad = Math.round(w * 0.02);
    const fx = pad;
    const fy = pad;
    const fw = w - pad * 2;
    const fh = h - pad * 2;

    ctx.save();
    handDrawnRectPath(ctx, fx, fy, fw, fh, Math.round(w * 0.09), 10, opts.seed + 3);
    ctx.clip();
    drawCover(ctx, img, fx, fy, fw, fh, 0.35);

    const count = Math.round(5 + density * 15);
    const anchors: Array<[number, number, number, boolean]> = [
      // bottom meadow stems (signature look of Image 3)
      [0.18, 0.87, 0.056, true],
      [0.34, 0.82, 0.062, true],
      [0.64, 0.84, 0.058, true],
      [0.78, 0.82, 0.06, true],
      [0.1, 0.72, 0.045, true],
      [0.88, 0.78, 0.042, true],
      // floating edge flowers
      [0.12, 0.22, 0.036, false],
      [0.24, 0.36, 0.062, true],
      [0.82, 0.18, 0.04, false],
      [0.86, 0.38, 0.056, false],
      [0.64, 0.14, 0.048, true],
      [0.44, 0.28, 0.036, false],
      [0.16, 0.54, 0.042, true],
      [0.82, 0.58, 0.038, false],
      [0.52, 0.72, 0.04, true],
      [0.28, 0.14, 0.032, false],
      [0.72, 0.32, 0.034, false],
      [0.9, 0.24, 0.032, false],
      [0.08, 0.4, 0.038, false],
      [0.58, 0.52, 0.034, false],
    ];
    for (let i = 0; i < Math.min(count, anchors.length); i++) {
      const a = anchors[i]!;
      const jx = (rng() - 0.5) * 0.06;
      const jy = (rng() - 0.5) * 0.05;
      const size = w * a[2] * (0.85 + rng() * 0.3);
      const rot = (rng() - 0.5) * 0.5;
      const stemCurve = (rng() - 0.5) * 1.1;
      const stemLen = size * (2.0 + rng() * 1.8);
      drawFlower(ctx, fx + fw * (a[0] + jx), fy + fh * (a[1] + jy), size, rot, a[3], stemCurve, stemLen, Math.max(4, size * 0.095));
    }

    // Depth layer: draw segmented person cutout ABOVE the flowers so flowers stay behind!
    if (opts.personCutoutUrl) {
      const personImg = await loadImg(opts.personCutoutUrl);
      if (personImg) {
        ctx.drawImage(personImg, fx, fy, fw, fh);
      }
    }
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(4, w * 0.0055);
    handDrawnRectPath(ctx, fx, fy, fw, fh, Math.round(w * 0.09), 10, opts.seed + 3);
    ctx.stroke();
  } else if (opts.filterId === "polaroid") {
    // Image 4: Hand-drawn white Polaroid card + caption below photo.
    const outerPad = Math.round(w * 0.025);
    const ox = outerPad;
    const oy = outerPad;
    const ow = w - outerPad * 2;
    const oh = h - outerPad * 2;

    ctx.save();
    handDrawnRectPath(ctx, ox, oy, ow, oh, Math.round(w * 0.085), 9, opts.seed + 11);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(4, w * 0.005);
    ctx.stroke();
    ctx.restore();

    const inset = Math.round(w * 0.048);
    const px = ox + inset;
    const py = oy + inset;
    const pw = ow - inset * 2;
    const ph = Math.round(oh * 0.77);

    ctx.save();
    handDrawnRectPath(ctx, px, py, pw, ph, Math.round(w * 0.075), 8, opts.seed + 19);
    ctx.clip();
    drawCover(ctx, img, px, py, pw, ph, 0.35);

    // Light optional corner flower sprinkles controlled by density slider
    const sprinkles = Math.round(Math.max(0, (density - 0.35) * 8));
    const corners: Array<[number, number]> = [
      [0.12, 0.14],
      [0.88, 0.14],
      [0.12, 0.86],
      [0.88, 0.86],
      [0.5, 0.1],
    ];
    for (let i = 0; i < Math.min(sprinkles, corners.length); i++) {
      const pt = corners[i]!;
      drawFlower(ctx, px + pw * pt[0], py + ph * pt[1], w * 0.035, (rng() - 0.5) * 0.6, false, 0, 0, 4);
    }
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, w * 0.0038);
    handDrawnRectPath(ctx, px, py, pw, ph, Math.round(w * 0.075), 8, opts.seed + 19);
    ctx.stroke();

    const textY = py + ph + Math.round(oh * 0.048);
    drawCaptionLines(ctx, caption || opts.animalNameVi, ox + ow / 2, textY, pw * 0.92, Math.round(w * 0.046), Math.round(w * 0.062));
  } else if (opts.filterId === "animal-frame") {
    // Image 2: Thick white border filled with line-art animals + time + animal name below.
    const outerPad = Math.round(w * 0.02);
    const ox = outerPad;
    const oy = outerPad;
    const ow = w - outerPad * 2;
    const oh = h - outerPad * 2;

    ctx.save();
    handDrawnRectPath(ctx, ox, oy, ow, oh, Math.round(w * 0.095), 9, opts.seed + 23);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.clip();

    // Inner photo window (centered vertically a little high for the label below)
    const pw = Math.round(ow * 0.54);
    const ph = Math.round(oh * 0.58);
    const px = ox + Math.round((ow - pw) / 2);
    const py = oy + Math.round(oh * 0.19);

    // Scatter line-art animals around the white margin
    const ringSlots: Array<[number, number]> = [
      // top
      [0.2, 0.1],
      [0.5, 0.11],
      [0.82, 0.1],
      // left
      [0.12, 0.28],
      [0.11, 0.49],
      [0.12, 0.7],
      // right
      [0.88, 0.3],
      [0.89, 0.52],
      [0.88, 0.73],
      // bottom corners
      [0.24, 0.87],
      [0.76, 0.87],
      [0.36, 0.12],
      [0.65, 0.12],
      [0.13, 0.85],
      [0.86, 0.85],
    ];
    const count = Math.round(6 + density * (ringSlots.length - 6));
    for (let i = 0; i < Math.min(count, ringSlots.length); i++) {
      const slot = ringSlots[i]!;
      const ax = ox + ow * (slot[0] + (rng() - 0.5) * 0.025);
      const ay = oy + oh * (slot[1] + (rng() - 0.5) * 0.025);
      const size = w * (0.175 + rng() * 0.045);
      const rot = (rng() - 0.5) * 0.65;
      drawAnimalLineArt(ctx, opts.animalId, ax, ay, size, rot, INK, 4.2);
    }

    // Inner photo
    ctx.save();
    handDrawnRectPath(ctx, px, py, pw, ph, Math.round(w * 0.07), 6, opts.seed + 31);
    ctx.clip();
    drawCover(ctx, img, px, py, pw, ph, 0.35);
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3.5, w * 0.0042);
    handDrawnRectPath(ctx, px, py, pw, ph, Math.round(w * 0.07), 6, opts.seed + 31);
    ctx.stroke();

    // Timestamp + animal name centered underneath the inner photo
    const labelY = py + ph + Math.round(oh * 0.042);
    drawCaptionLines(ctx, timeText, ox + ow / 2, labelY, pw, Math.round(w * 0.052), Math.round(w * 0.062));
    drawCaptionLines(ctx, caption || opts.animalNameVi, ox + ow / 2, labelY + Math.round(w * 0.064), ow * 0.5, Math.round(w * 0.048), Math.round(w * 0.058));
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(4, w * 0.0055);
    handDrawnRectPath(ctx, ox, oy, ow, oh, Math.round(w * 0.095), 9, opts.seed + 23);
    ctx.stroke();
  } else {
    // Images 5 & 6: Yellow 50/50 split card with photo-cutout animal silhouettes.
    const isCaptionSplit = opts.filterId === "split-caption";
    const pad = Math.round(w * 0.02);
    const fx = pad;
    const fy = pad;
    const fw = w - pad * 2;
    const fh = h - pad * 2;
    const splitY = fy + Math.round(fh * 0.5);

    ctx.save();
    handDrawnRectPath(ctx, fx, fy, fw, fh, Math.round(w * 0.085), 8, opts.seed + 41);
    ctx.clip();

    // Top half: pastel yellow background
    ctx.fillStyle = YELLOW;
    ctx.fillRect(fx, fy, fw, splitY - fy);

    // Bottom half: photo cover
    drawCover(ctx, img, fx, splitY, fw, fy + fh - splitY, 0.35);

    // Divider line
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(fx, splitY);
    ctx.lineTo(fx + fw, splitY);
    ctx.stroke();

    // Top half animal cutouts
    const topSlots: Array<[number, number]> = isCaptionSplit
      ? [
          [0.18, 0.16],
          [0.54, 0.14],
          [0.82, 0.18],
          [0.16, 0.38],
          [0.78, 0.36],
          [0.52, 0.43],
          [0.36, 0.25],
          [0.88, 0.28],
        ]
      : [
          [0.2, 0.15],
          [0.72, 0.16],
          [0.48, 0.28],
          [0.22, 0.38],
          [0.78, 0.39],
          [0.46, 0.12],
          [0.86, 0.24],
          [0.12, 0.26],
        ];
    const topCount = Math.round(3 + density * (topSlots.length - 3));
    for (let i = 0; i < Math.min(topCount, topSlots.length); i++) {
      const slot = topSlots[i]!;
      const cx = fx + fw * (slot[0] + (rng() - 0.5) * 0.03);
      const cy = fy + fh * (slot[1] + (rng() - 0.5) * 0.025);
      const size = w * (isCaptionSplit ? 0.21 : 0.25) * (0.85 + rng() * 0.25);
      const rot = (rng() - 0.5) * 0.85;
      drawAnimalPhotoCutout(ctx, img, opts.animalId, cx, cy, size, rot, rng(), rng(), {
        withOutline: isCaptionSplit,
        withSpots: isCaptionSplit,
      });
    }

    // Center timestamp + caption on yellow top (Image 5 only)
    if (isCaptionSplit) {
      const capY = fy + fh * 0.22;
      ctx.save();
      ctx.fillStyle = "rgba(249,243,123,0.72)";
      ctx.beginPath();
      ctx.roundRect(fx + fw * 0.26, capY - 12, fw * 0.48, w * 0.18, 24);
      ctx.fill();
      ctx.restore();
      drawCaptionLines(ctx, timeText, fx + fw / 2, capY, fw * 0.48, Math.round(w * 0.044), Math.round(w * 0.052));
      drawCaptionLines(ctx, caption || opts.animalNameVi, fx + fw / 2, capY + Math.round(w * 0.062), fw * 0.5, Math.round(w * 0.042), Math.round(w * 0.05));
    }

    // Bottom half animal stamps over photo
    const botSlots: Array<[number, number]> = [
      [0.12, 0.64],
      [0.88, 0.64],
      [0.12, 0.88],
      [0.88, 0.88],
      [0.5, 0.89],
      [0.28, 0.58],
      [0.74, 0.58],
    ];
    const botCount = Math.round(2 + density * (botSlots.length - 2));
    for (let i = 0; i < Math.min(botCount, botSlots.length); i++) {
      const slot = botSlots[i]!;
      const cx = fx + fw * (slot[0] + (rng() - 0.5) * 0.025);
      const cy = fy + fh * (slot[1] + (rng() - 0.5) * 0.02);
      const size = w * (isCaptionSplit ? 0.2 : 0.22) * (0.85 + rng() * 0.2);
      const rot = (rng() - 0.5) * 0.55;
      if (isCaptionSplit) {
        drawAnimalLineArt(ctx, opts.animalId, cx, cy, size, rot, YELLOW, 4.4);
      } else {
        drawAnimalLineArt(ctx, opts.animalId, cx, cy, size, rot, YELLOW, 1.5, YELLOW);
      }
    }

    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(4, w * 0.0052);
    handDrawnRectPath(ctx, fx, fy, fw, fh, Math.round(w * 0.085), 8, opts.seed + 41);
    ctx.stroke();
  }

  return c.toDataURL("image/jpeg", 0.9);
}
