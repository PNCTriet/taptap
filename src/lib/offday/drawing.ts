/**
 * Off Day artboard model. While drawing, strokes are points normalised by the
 * artboard width (x/width, y/width). On submit they are rasterised to a
 * cropped transparent PNG data URL, as in demo-v5 (state.drawings[id].dataUrl).
 */
export type Point = [number, number];
export interface Stroke {
  points: Point[];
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
  ctx.strokeStyle = BRUSH_COLOR;
  ctx.lineWidth = BRUSH_PX;
  for (const s of strokes) {
    const pts = s.points;
    if (pts.length === 0) continue;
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
