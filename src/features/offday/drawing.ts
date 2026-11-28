/**
 * Off Day drawing model. Strokes are stored as normalised points (0..1 of the
 * square artboard), so a drawing can be re-rendered at any size and recoloured
 * (black on the map/collection, white on the lion memorial screen).
 */
export type Point = [number, number];
export interface Stroke {
  points: Point[];
}

export interface Drawing {
  animalId: string;
  strokes: Stroke[];
  /** Seconds the visitor spent drawing (used later for Wrapped titles). */
  seconds: number;
  /** True when the 60s timer ran out and the drawing was submitted automatically. */
  autoSubmitted: boolean;
  createdAt: string;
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

export function hasInk(drawing: Pick<Drawing, "strokes"> | undefined | null): boolean {
  return Boolean(drawing && drawing.strokes.some((s) => s.points.length > 0));
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Brush width in normalised units (≈7px on a 430px-wide artboard, like demo v5). */
export const BRUSH_WIDTH = 0.017;

/**
 * Padded bounding box of the ink, used as the SVG viewBox so a drawing fills
 * its frame (result card, carousel, collection grid). Points use x/width and
 * y/width, so y can exceed 1 on tall artboards.
 */
export function inkViewBox(strokes: Stroke[], minSize = 0.42): string {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes) for (const [x, y] of s.points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return "0 0 1 1";
  const size = Math.max(maxX - minX, maxY - minY, minSize) + BRUSH_WIDTH * 2 + 0.08;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return `${r(cx - size / 2)} ${r(cy - size / 2)} ${r(size)} ${r(size)}`;
}
