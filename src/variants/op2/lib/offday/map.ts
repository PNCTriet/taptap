/** Personal-map helpers: the v7 map asset, enclosure positions and the idle motion pick. */
import type { OffdayAnimal } from "@/variants/op2/data/offday/animals";

/** Thư's v7 line-art map (demo 7), cropped to the drawing. */
export const MAP_IMAGE = "/offday/map-v7.png";
/** Where the map's "Finish the walk" button goes. */
export const WRAPPED_PATH = "/wrapped";
export const MAP_W = 1715;
export const MAP_H = 1085;
export const MAP_ASPECT = MAP_W / MAP_H;

export type Motion = "bob" | "sway" | "bounce";
const MOTIONS: Motion[] = ["bob", "sway", "bounce"];

/** Same hash as demo-v5 pickMotion(). */
export function pickMotion(id: string): Motion {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h + id.charCodeAt(i) * 17) % MOTIONS.length;
  return MOTIONS[h]!;
}

/** Centre of the enclosure picture, in % of the map (demo-v7 animalSnap). */
export function cellPosition(a: OffdayAnimal): { x: number; y: number } {
  return { x: a.cell.x, y: a.cell.y };
}
