/**
 * Nhi's photo filters, drawn to her 2112.ai file (29/12/2026).
 *
 * Everything is laid out in artboard units (the 440 x 956 screen in the file) inside one of her
 * hand-drawn frames, then scaled to the output width. Four filters are on the picker:
 *  - flower       : stickers scattered over the photo, behind the person
 *  - polaroid     : white card with a caption under the photo
 *  - animal-frame : small photo in a ring of the enclosure's animal, with the time and the name
 *  - split        : yellow top with the photo showing through animal cut-outs, photo below.
 *                   `split-caption` uses line stickers and text, `split-solid` uses silhouettes.
 * The dice also reaches `split-solid` and the other sticker sets.
 */
import { FLOWER_LAYOUT, FRAMES, SPOT_STICKERS, type ArtFrame, type ArtPath } from "@/data/offday/nhi-art";
import type { PersonMaskResult } from "@/lib/offday/person-segment";

export type NhiFilterId = "flower" | "polaroid" | "animal-frame" | "split-caption" | "split-solid";
export type OverlayKind = keyof typeof SPOT_STICKERS;

export interface NhiFilterMeta {
  id: NhiFilterId;
  label: string;
  /** Vector in public/offday/nhi */
  icon: string;
}

/** The four round buttons on the filter step, in the order of the design. */
export const NHI_FILTERS: readonly NhiFilterMeta[] = [
  { id: "flower", label: "Hoa", icon: "filter-flower" },
  { id: "polaroid", label: "Polaroid", icon: "filter-polaroid" },
  { id: "animal-frame", label: "Khung thú", icon: "filter-animal" },
  { id: "split-caption", label: "Nửa vàng", icon: "filter-split" },
];

export const NHI_FILTER_IDS: readonly NhiFilterId[] = ["flower", "polaroid", "animal-frame", "split-caption", "split-solid"];
export const OVERLAY_KINDS = Object.keys(SPOT_STICKERS) as OverlayKind[];

export function isNhiFilterId(value: string | undefined | null): value is NhiFilterId {
  return Boolean(value && (NHI_FILTER_IDS as readonly string[]).includes(value));
}

/** The picker button a filter belongs to (both split styles share one). */
export function pickerIdFor(id: NhiFilterId): NhiFilterId {
  return id === "split-solid" ? "split-caption" : id;
}

export function hasCaption(id: NhiFilterId): boolean {
  return id === "polaroid" || id === "animal-frame" || id === "split-caption";
}

export const YELLOW = "#fffb78";
export const INK = "#000000";
const PAPER = "#ffffff";
export const NHI_FONT = '"DFVN Excalifont", "Quicksand", system-ui, sans-serif';

/** Room for the outline around a frame, in artboard units. */
export const FRAME_PAD = 2;

export function frameFor(id: NhiFilterId): ArtFrame {
  if (id === "polaroid") return FRAMES.polaroid;
  if (id === "animal-frame") return FRAMES.animal;
  return FRAMES.photo;
}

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

/** Seed 0 is the exact layout of the design; the dice moves to a random one. */
export function randomSeed(): number {
  return Math.floor(Math.random() * 100000) + 1;
}

export interface FilterRoll {
  filterId: NhiFilterId;
  overlay: OverlayKind;
  seed: number;
}

/** The dice: another filter, another layout, and any of Nhi's sticker sets for the photo overlay. */
export function rollFilter(current: NhiFilterId): FilterRoll {
  const pool = NHI_FILTER_IDS.filter((id) => pickerIdFor(id) !== pickerIdFor(current));
  return {
    filterId: pool[Math.floor(Math.random() * pool.length)] ?? "flower",
    overlay: OVERLAY_KINDS[Math.floor(Math.random() * OVERLAY_KINDS.length)] ?? "flower",
    seed: randomSeed(),
  };
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Slider position to a sticker count: the middle is the design, the left end `min`, the right end everything. */
export function countFor(density: number, min: number, design: number, max: number): number {
  const v = Math.max(0, Math.min(1, density));
  return Math.round(v <= 0.5 ? min + (design - min) * v * 2 : design + (max - design) * (v - 0.5) * 2);
}

// ---------------------------------------------------------------------------------------------
// Sticker layouts
// ---------------------------------------------------------------------------------------------

export interface OverlayItem {
  id: number;
  sprite: ArtPath;
  /** Centre inside FRAMES.photo. */
  x: number;
  y: number;
  scale: number;
  /** Degrees, clockwise. */
  rot: number;
}

/** Added past the middle of the slider, in the gaps the design leaves. */
const EXTRA_FLOWERS: ReadonlyArray<readonly [number, number, number]> = [
  [5, 340, 45], [4, 30, 230], [2, 60, 60], [6, 205, 500], [5, 352, 285], [4, 28, 430], [3, 160, 95], [2, 345, 340], [6, 230, 235],
];
/** Lower densities drop from the end, so the spread stays even. */
const FLOWER_ORDER = [1, 3, 4, 8, 7, 13, 6, 5, 2, 0, 16, 10, 9, 14, 12, 11, 15];

export function overlayColor(kind: OverlayKind): string {
  return kind === "flower" ? PAPER : YELLOW;
}

export function layoutOverlay(
  kind: OverlayKind,
  density: number,
  seed: number,
  blocked: (nx: number, ny: number) => boolean = () => false
): OverlayItem[] {
  const base = FLOWER_ORDER.map((i) => FLOWER_LAYOUT[i]!);
  const slots = [...base, ...EXTRA_FLOWERS].slice(0, countFor(density, 4, base.length, base.length + EXTRA_FLOWERS.length));
  const sprites: readonly ArtPath[] = SPOT_STICKERS[kind];
  const rng = makeRng(seed);
  const { w, h } = FRAMES.photo;
  return slots
    .map(([type, x, y], id) => {
      const j = [rng(), rng(), rng(), rng()] as const;
      const moved = seed !== 0;
      const pick = kind === "flower" ? type : id;
      return {
        id,
        sprite: sprites[pick % sprites.length]!,
        x: moved ? Math.max(24, Math.min(w - 24, x + (j[0] - 0.5) * 44)) : x,
        y: moved ? Math.max(24, Math.min(h - 24, y + (j[1] - 0.5) * 44)) : y,
        scale: moved ? 0.85 + j[2] * 0.3 : 1,
        rot: moved ? (j[3] - 0.5) * 30 : 0,
      };
    })
    .filter((item) => !blocked(item.x / w, item.y / h));
}

/** [centre x, centre y, degrees clockwise, scale factor] inside the filter's frame. */
type Slot = readonly [number, number, number, number?];

const RING: { slots: readonly Slot[]; design: number } = {
  slots: [
    [213, 68, -19], [58, 264, 26], [340, 197, 18], [301, 464, -19], [103, 462, 18], [53, 138, -19], [312, 66, 34], [106, 59, 22],
    [345, 388, 16], [47, 389, -19], [370, 294, -19],
    [159, 40, 10, 0.62], [262, 36, -12, 0.62], [28, 200, 8, 0.62], [354, 122, -10, 0.62], [346, 341, 12, 0.62],
  ],
  design: 11,
};
const SPLIT_TOP: { slots: readonly Slot[]; design: number } = {
  slots: [
    [93, 61, -3], [319, 65, 18], [214, 201, -22], [75, 185, 20], [205, 55, 20], [279, 138, -12],
    [147, 118, 10, 0.66], [336, 196, 8, 0.7], [30, 122, -12, 0.66], [262, 40, -14, 0.6],
  ],
  design: 6,
};
const SPLIT_BOTTOM: { slots: readonly Slot[]; design: number } = {
  slots: [[58, 314, 3], [320, 465, 20], [69, 434, -12], [339, 389, -14], [350, 304, 10, 0.75], [128, 490, 14, 0.75], [258, 492, -10, 0.75]],
  design: 4,
};
/** Where the yellow half ends inside FRAMES.photo. */
const SPLIT_Y = 247;

function placeSlots(set: { slots: readonly Slot[]; design: number }, density: number, rng: () => number, seed: number, min: number) {
  return set.slots.slice(0, countFor(density, min, set.design, set.slots.length)).map(([x, y, rot, scale = 1]) => {
    const j = [rng(), rng(), rng()] as const;
    if (seed === 0) return { x, y, rot, scale };
    return { x: x + (j[0] - 0.5) * 16, y: y + (j[1] - 0.5) * 16, rot: rot + (j[2] - 0.5) * 30, scale };
  });
}

// ---------------------------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------------------------

/** Nhi drew 12 enclosures; the ids in use today that share or miss a drawing point at the nearest art. */
const STICKER_ALIASES: Record<string, string> = { nai: "huousao", linhduong: "huousao" };
/** Stickers are saved at four times their artboard size. */
export const STICKER_K = 4;

export function stickerSrc(animalId: string, style: "line" | "solid"): string {
  return `/offday/nhi/stickers/${STICKER_ALIASES[animalId] ?? animalId}-${style}.svg`;
}

export function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function loadNhiFont(): Promise<void> {
  try {
    await document.fonts?.load(`21px ${NHI_FONT}`, "Ảnh");
  } catch {
    // Canvas falls back to the next font in the list.
  }
}

function makeLayer(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return { canvas, ctx: canvas.getContext("2d")! };
}

/** The black sticker art recoloured, at its saved size. */
function tint(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const { canvas, ctx } = makeLayer(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function stamp(
  ctx: CanvasRenderingContext2D,
  art: HTMLImageElement | HTMLCanvasElement,
  at: { x: number; y: number; rot: number; scale: number },
  scale: number,
  maxWidth: number
) {
  const aw = (art instanceof HTMLImageElement ? art.naturalWidth : art.width) / STICKER_K;
  const ah = (art instanceof HTMLImageElement ? art.naturalHeight : art.height) / STICKER_K;
  // Long animals (elephant, crocodile) are held to the footprint of the ones in the design, clear of the text.
  const k = Math.min(scale, 78 / ah, maxWidth / aw) * at.scale;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate((at.rot * Math.PI) / 180);
  ctx.drawImage(art, (-aw * k) / 2, (-ah * k) / 2, aw * k, ah * k);
  ctx.restore();
}

/** Cover-fit. biasY 0 keeps the top of the photo, 1 the bottom. */
export function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, biasY = 0.35) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) * biasY, sw, sh, x, y, w, h);
}

/** Crop position that keeps the person's head in the lower half of the split filter. */
export function splitBias(mask: PersonMaskResult | null | undefined, visible: number): number {
  if (!mask || visible >= 1) return 0.35;
  for (let row = 0; row < mask.rows; row++) {
    let covered = 0;
    for (let col = 0; col < mask.cols; col++) covered += (mask.maskGrid[row * mask.cols + col] ?? 0) > 0.4 ? 1 : 0;
    if (covered > 0) return Math.max(0, Math.min(1, (row / mask.rows - 0.05) / (1 - visible)));
  }
  return 0.35;
}

function inkFrame(ctx: CanvasRenderingContext2D, path: Path2D) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.stroke(path);
}

/** Centred text on up to two lines; shrinks when a caption is still too wide. */
function drawText(ctx: CanvasRenderingContext2D, value: string, cx: number, baseline: number, size: number, maxWidth: number, maxLines = 1, leading = 1.2) {
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `${size}px ${NHI_FONT}`;
  const lines: string[] = [];
  let line = "";
  for (const word of value.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && lines.length < maxLines - 1 && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  const widest = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
  const fit = Math.min(1, maxWidth / widest);
  ctx.font = `${size * fit}px ${NHI_FONT}`;
  lines.forEach((l, i) => ctx.fillText(l, cx, baseline + i * size * leading));
}

/** Where a tap edits the text, in frame units: [x, y, w, h]. */
export const CAPTION_BOX: Partial<Record<NhiFilterId, readonly [number, number, number, number]>> = {
  polaroid: [32, 523, 320, 34],
  "animal-frame": [135, 455, 130, 32],
  "split-caption": [142, 124, 118, 40],
};

// ---------------------------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------------------------

export interface NhiRenderOptions {
  filterId: NhiFilterId;
  animalId: string;
  animalNameVi: string;
  /** 0..1, the slider. 0.5 is the design. */
  density: number;
  seed: number;
  overlay?: OverlayKind;
  caption?: string;
  timeText?: string;
  /** Output width in px. The height follows the frame. */
  width?: number;
  /** JPEG quality, 0.9 by default. */
  quality?: number;
  person?: PersonMaskResult | null;
  /** True when a sticker centre at (nx, ny) would sit on the person. */
  blocked?: (nx: number, ny: number) => boolean;
}

export async function renderNhiFilter(photoSrc: string, opts: NhiRenderOptions): Promise<string> {
  const { filterId, seed, density } = opts;
  const split = filterId === "split-caption" || filterId === "split-solid";
  const style = filterId === "split-solid" ? "solid" : "line";
  const [img, sticker, cutout] = await Promise.all([
    loadImg(photoSrc),
    split || filterId === "animal-frame" ? loadImg(stickerSrc(opts.animalId, style)) : null,
    filterId === "flower" && opts.person ? loadImg(opts.person.cutoutUrl) : null,
    loadNhiFont(),
  ]);
  if (!img) return photoSrc;

  const frame = frameFor(filterId);
  const { w, h } = frame;
  const width = opts.width ?? 1080;
  const k = width / (w + FRAME_PAD * 2);
  const { canvas, ctx } = makeLayer(width, (h + FRAME_PAD * 2) * k);
  if (!ctx) return photoSrc;
  const outline = new Path2D(frame.d);
  const time = opts.timeText ?? formatTimeHHMM();
  const caption = opts.caption?.trim() || defaultCaptionFor(opts.animalId, opts.animalNameVi, filterId);
  const rng = makeRng(seed);

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, k, FRAME_PAD * k, FRAME_PAD * k);

  ctx.save();
  ctx.clip(outline);
  if (filterId === "flower") {
    const kind = opts.overlay ?? "flower";
    drawCover(ctx, img, 0, 0, w, h);
    ctx.fillStyle = overlayColor(kind);
    for (const item of layoutOverlay(kind, density, seed, opts.blocked)) {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate((item.rot * Math.PI) / 180);
      ctx.scale(item.scale, item.scale);
      ctx.translate(-item.sprite.w / 2, -item.sprite.h / 2);
      ctx.fill(new Path2D(item.sprite.d));
      ctx.restore();
    }
    if (cutout) drawCover(ctx, cutout, 0, 0, w, h);
  } else if (filterId === "polaroid") {
    const win = FRAMES.polaroidWindow;
    ctx.translate(win.x - frame.x, win.y - frame.y);
    const inner = new Path2D(win.d);
    ctx.save();
    ctx.clip(inner);
    drawCover(ctx, img, 0, 0, win.w, win.h);
    // The design has a clean photo. Past the middle, the slider adds flowers in the corners.
    const corners = [[40, 60], [318, 70], [46, 440], [312, 436], [178, 40]] as const;
    ctx.fillStyle = PAPER;
    corners.slice(0, countFor(density, 0, 0, corners.length)).forEach(([x, y], i) => {
      const s = SPOT_STICKERS.flower[(i + seed) % SPOT_STICKERS.flower.length]!;
      ctx.save();
      ctx.translate(x - s.w / 2, y - s.h / 2);
      ctx.fill(new Path2D(s.d));
      ctx.restore();
    });
    ctx.restore();
    inkFrame(ctx, inner);
    ctx.translate(frame.x - win.x, frame.y - win.y);
    drawText(ctx, caption, 190.4, 542.6, 18, 330);
  } else if (filterId === "animal-frame") {
    if (sticker) for (const slot of placeSlots(RING, density, rng, seed, 4)) stamp(ctx, sticker, slot, 0.74, 62);
    const win = FRAMES.animalWindow;
    ctx.save();
    ctx.translate(win.x - frame.x, win.y - frame.y);
    const inner = new Path2D(win.d);
    ctx.fillStyle = PAPER;
    ctx.fill(inner);
    ctx.save();
    ctx.clip(inner);
    drawCover(ctx, img, 0, 0, win.w, win.h);
    ctx.restore();
    inkFrame(ctx, inner);
    ctx.restore();
    drawText(ctx, time, 198.8, 451.8, 21, 130);
    drawText(ctx, caption, 198.8, 477, 21, 130);
  } else {
    const lower = h - SPLIT_Y;
    const visible = Math.min(1, lower / w / (img.naturalHeight / img.naturalWidth));
    drawCover(ctx, img, 0, SPLIT_Y, w, lower, splitBias(opts.person, visible));
    if (sticker) {
      const yellow = tint(sticker, YELLOW);
      for (const slot of placeSlots(SPLIT_BOTTOM, density, rng, seed, 2)) stamp(ctx, yellow, slot, 0.68, 56);
    }
    // Yellow half: the photo shows through the animals.
    const holes = makeLayer(canvas.width, (SPLIT_Y + 8) * k);
    holes.ctx.setTransform(k, 0, 0, k, FRAME_PAD * k, FRAME_PAD * k);
    if (sticker) for (const slot of placeSlots(SPLIT_TOP, density, rng, seed, 3)) stamp(holes.ctx, sticker, slot, 0.68, 52);
    holes.ctx.globalCompositeOperation = "source-in";
    drawCover(holes.ctx, img, 0, 0, w, h);
    ctx.fillStyle = YELLOW;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(w + 4, -4);
    ctx.lineTo(w + 4, SPLIT_Y + 3);
    ctx.quadraticCurveTo(w * 0.55, SPLIT_Y - 1, -4, SPLIT_Y);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(holes.canvas, 0, 0);
    ctx.restore();
    if (filterId === "split-caption") {
      drawText(ctx, time, 201.5, 120.4, 14, 118);
      drawText(ctx, caption, 201.5, 137.2, 14, 98, 2);
    }
  }
  ctx.restore();
  inkFrame(ctx, outline);

  return canvas.toDataURL("image/jpeg", opts.quality ?? 0.9);
}
