/**
 * Off Day artboard model. While drawing, strokes are points normalised by the
 * artboard width (x/width, y/width). On submit they are rasterised to a
 * cropped transparent PNG data URL, as in demo-v5 (state.drawings[id].dataUrl).
 */
import {
  PHOTO_FILTERS,
  getPhotoFilter,
  renderFilteredPhoto,
  type PhotoFilterId,
  type PhotoFilterSpec,
} from "./photo-filters";

export { PHOTO_FILTERS, getPhotoFilter, type PhotoFilterId, type PhotoFilterSpec };

export type Point = [number, number];
export type InkColor = "#111111" | "#ffffff";
export interface Stroke {
  points: Point[];
  color?: InkColor;
}


/** Round to 4 decimals to keep localStorage small. */
export function roundPoint([x, y]: Point): Point {
  return [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000];
}

/** SVG path (viewBox 0 0 1 1) for one stroke; a single tap becomes a dot. */
export function strokeToPath(stroke: Stroke): string {
  const pts = stroke.points;
  if (pts.length === 0) return "";
  const [x0, y0] = pts[0]!;
  if (pts.length === 1) return `M${x0} ${y0}L${x0 + 0.0001} ${y0}`;
  let d = `M${x0} ${y0}`;
  // Quadratic smoothing through midpoints for a hand-drawn but clean line.
  for (let i = 1; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[i + 1]!;
    d += `Q${x1} ${y1} ${(x1 + x2) / 2} ${(y1 + y2) / 2}`;
  }
  const [xl, yl] = pts[pts.length - 1]!;
  d += `L${xl} ${yl}`;
  return d;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = a[0] + t * dx;
  const cy = a[1] + t * dy;
  return Math.hypot(p[0] - cx, p[1] - cy);
}

/** Stroke eraser: indexes of strokes that pass within `radius` of `p`. */
export function strokesHitAt(strokes: Stroke[], p: Point, radius: number): number[] {
  const hits: number[] = [];
  strokes.forEach((s, i) => {
    const pts = s.points;
    if (pts.length === 1) {
      if (Math.hypot(p[0] - pts[0]![0], p[1] - pts[0]![1]) <= radius) hits.push(i);
      return;
    }
    for (let k = 1; k < pts.length; k++) {
      if (distToSegment(p, pts[k - 1]!, pts[k]!) <= radius) {
        hits.push(i);
        return;
      }
    }
  });
  return hits;
}

export function hasInk(strokes: Stroke[]): boolean {
  return strokes.some((s) => s.points.length > 1);
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Drawing area of the v2 board (Figma WIREFRAME v2, "Chọn bút"), in frame px. */
export const BOARD_W = 361;
export const BOARD_H = 469;
/** Brush: 12px black at the 361px board (Thư, demo 7 round 2; was 7px). */
export const BRUSH_PX = 12;
export const BRUSH_COLOR = "#111111";

/** 1×1 transparent PNG used for "saved without ink" drawings. */
export const BLANK_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/**
 * Rasterise strokes and crop to the ink with transparent background
 * (port of demo-v5 cropTransparentPng). Browser only.
 */
export function strokesToPng(strokes: Stroke[], widthPx: number, heightPx: number, dpr = 2): string {
  if (!hasInk(strokes) && !strokes.some((s) => s.points.length === 1)) return BLANK_PNG;
  const w = Math.max(1, Math.round(widthPx * dpr));
  const h = Math.max(1, Math.round(heightPx * dpr));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return BLANK_PNG;
  ctx.scale(dpr, dpr);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = BRUSH_PX;
  for (const s of strokes) {
    const pts = s.points;
    if (pts.length === 0) continue;
    ctx.strokeStyle = s.color ?? BRUSH_COLOR;
    ctx.beginPath();
    ctx.moveTo(pts[0]![0] * widthPx, pts[0]![1] * widthPx);
    if (pts.length === 1) ctx.lineTo(pts[0]![0] * widthPx + 0.1, pts[0]![1] * widthPx);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k]![0] * widthPx, pts[k]![1] * widthPx);
    ctx.stroke();
  }
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return BLANK_PNG;
  const pad = 8 * dpr;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext("2d")?.drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

export function isBlankDrawing(dataUrl: string | undefined | null): boolean {
  return !dataUrl || dataUrl === BLANK_PNG;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function traceRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Downscale a captured/picked photo so editing and localStorage stay fast on mobile.
 */
export async function compressPhotoBlob(source: Blob | string, maxDim = 1080): Promise<string> {
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    const img = await loadImg(url);
    if (!img) return typeof source === "string" ? source : "";
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(iw, ih));
    const w = Math.max(1, Math.round(iw * scale));
    const h = Math.max(1, Math.round(ih * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.88);
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}

/**
 * Composite the background photo + filter + optional "off đây" frame + B&W strokes
 * into a compact JPEG data URL for ResultScreen, Collection, and Wrapped.
 */
export async function composePhotoDrawingDataUrl({
  photoSrc,
  filterId,
  frame,
  strokes,
  widthPx = BOARD_W,
  heightPx = BOARD_H,
  dpr = 2,
  logoSrc = "/offday/nhi/logo.png",
}: {
  photoSrc: string;
  filterId: PhotoFilterId;
  frame: boolean;
  strokes: Stroke[];
  widthPx?: number;
  heightPx?: number;
  dpr?: number;
  logoSrc?: string;
}): Promise<string> {
  const [photo, logo] = await Promise.all([loadImg(photoSrc), frame ? loadImg(logoSrc) : Promise.resolve(null)]);
  if (!photo) return BLANK_PNG;

  const w = Math.max(1, Math.round(widthPx * dpr));
  const h = Math.max(1, Math.round(heightPx * dpr));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return BLANK_PNG;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, widthPx, heightPx);

  const padX = frame ? 12 : 0;
  const padTop = frame ? 48 : 0;
  const padBottom = frame ? 14 : 0;
  const photoX = padX;
  const photoY = padTop;
  const photoW = widthPx - padX * 2;
  const photoH = heightPx - padTop - padBottom;

  ctx.save();
  if (frame) {
    traceRoundedRect(ctx, photoX, photoY, photoW, photoH, 20);
    ctx.clip();
  }
  renderFilteredPhoto(ctx, photo, photoX, photoY, photoW, photoH, filterId);
  ctx.restore();

  if (frame) {
    if (logo && logo.naturalWidth > 0) {
      const lh = 26;
      const lw = (logo.naturalWidth / logo.naturalHeight) * lh;
      ctx.drawImage(logo, (widthPx - lw) / 2, 12, lw, lh);
    }
    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    traceRoundedRect(ctx, photoX, photoY, photoW, photoH, 20);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = BRUSH_PX;
  for (const s of strokes) {
    const pts = s.points;
    if (pts.length === 0) continue;
    ctx.strokeStyle = s.color ?? BRUSH_COLOR;
    ctx.beginPath();
    ctx.moveTo(pts[0]![0] * widthPx, pts[0]![1] * widthPx);
    if (pts.length === 1) ctx.lineTo(pts[0]![0] * widthPx + 0.1, pts[0]![1] * widthPx);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k]![0] * widthPx, pts[k]![1] * widthPx);
    ctx.stroke();
  }
  ctx.restore();

  return c.toDataURL("image/jpeg", 0.84);
}
