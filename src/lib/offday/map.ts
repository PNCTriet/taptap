/**
 * Personal-map helpers ported from demo-v5 app.js (enclosureOffset clamp,
 * seeded organic pad outline, motion pick).
 */
import type { OffdayAnimal } from "@/data/offday/animals";

export const MAP_IMAGE = "/offday/map-v3.webp";
/** Where the map's "Finish the walk" button goes. */
export const WRAPPED_PATH = "/offday/wrapped";
export const MAP_ASPECT = 864 / 1152;

export type Motion = "bob" | "sway" | "bounce";
const MOTIONS: Motion[] = ["bob", "sway", "bounce"];

/** Same hash as demo-v5 pickMotion(). */
export function pickMotion(id: string): Motion {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h + id.charCodeAt(i) * 17) % MOTIONS.length;
  return MOTIONS[h]!;
}

/** Cell centre in % of the map, kept off hard edges like demo-v5 enclosureOffset(). */
export function cellPosition(a: OffdayAnimal): { x: number; y: number } {
  return { x: Math.max(16.5, Math.min(83.5, a.cell.x)), y: Math.max(9, Math.min(88, a.cell.y)) };
}

function seededRand(seed: number): number {
  const x = Math.sin((seed + 1) * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

/** Organic soft pad (viewBox 0 0 100 70), port of demo-v5 enclosurePenPath(). */
export function enclosurePadPath(seed: number): string {
  const n = 7;
  const pts: { x: number; y: number }[] = [];
  const aspect = 0.5 + seededRand(seed * 3 + 1) * 0.24;
  for (let i = 0; i < n; i++) {
    let ang = (i / n) * Math.PI * 2 - Math.PI / 2;
    ang += (seededRand(seed * 13 + i) - 0.5) * 0.38;
    let wobble = 0.55 + seededRand(seed * 11 + i * 17) * 0.58;
    if (seededRand(seed * 19 + i * 7) > 0.42) wobble *= 0.58;
    if (seededRand(seed * 29 + i * 3) > 0.72) wobble *= 1.25;
    const rx = 46 * wobble;
    const ry = 46 * aspect * (0.72 + seededRand(seed * 5 + i) * 0.42);
    pts.push({ x: 50 + Math.cos(ang) * rx, y: 35 + Math.sin(ang) * ry });
  }
  const get = (i: number) => pts[(i + n) % n]!;
  let d = "";
  for (let i = 0; i < n; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    if (i === 0) d += `M${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return `${d} Z`;
}
