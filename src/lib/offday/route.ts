import { ANIMALS, ANIMAL_ALIASES, getAnimal, getEgg, getSpot, type OffdayAnimal } from "@/data/offday/animals";
import { PATH_GRAPH, type MapPoint } from "@/data/offday/path-graph";

/** Casual walk used by demo-v5 (~80 m/min). */
export const WALK_METERS_PER_MINUTE = 80;
export const STEP_METERS = 0.75;

export type RouteResult = { path: string[]; dist: number };

type Edge = { to: string; w: number };

const LANDMARK_NAMES: Record<string, { en: string; vi: string }> = {
  "cong-a": { en: "Gate A", vi: "Cổng A" },
};

let graphCache: Record<string, Edge[]> | null = null;

function graph(): Record<string, Edge[]> {
  if (graphCache) return graphCache;
  const built: Record<string, Edge[]> = {};
  for (const [from, to, weight] of PATH_GRAPH.edges) {
    (built[from] ??= []).push({ to, w: weight });
    (built[to] ??= []).push({ to: from, w: weight });
  }
  graphCache = built;
  return built;
}

export function attachId(id: string): string {
  const animal = getAnimal(id);
  const snap = PATH_GRAPH.animalSnap[animal?.id ?? id];
  if (snap?.attach) return snap.attach;
  const egg = getEgg(id);
  if (egg) return nearestNodeId({ x: egg.cell.x, y: egg.cell.y }) ?? egg.id;
  return animal?.id ?? id;
}

export function nodePos(id: string): MapPoint | null {
  const node = PATH_GRAPH.nodes[id];
  if (node) return node;
  const spot = getSpot(id);
  const snap = spot ? PATH_GRAPH.animalSnap[spot.id] : undefined;
  if (snap) return { x: snap.mapX, y: snap.mapY };
  if (spot) return { x: spot.cell.x, y: spot.cell.y };
  return null;
}

export function enclosurePercent(animal: OffdayAnimal): MapPoint {
  const snap = PATH_GRAPH.animalSnap[animal.id];
  let x = snap?.mapX ?? animal.cell.x;
  let y = snap?.mapY ?? animal.cell.y;
  const attached = snap?.attach ? PATH_GRAPH.nodes[snap.attach] : undefined;
  if (attached) {
    x = attached.x + (x - attached.x) * 0.92;
    y = attached.y + (y - attached.y) * 0.92;
  }
  return { x, y };
}

export function shortestPath(from: string, to: string): RouteResult | null {
  if (from === to) return { path: [from], dist: 0 };
  const g = graph();
  if (!g[from]) return null;
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const used = new Set<string>();
  while (used.size < dist.size + g[from].length) {
    let current: string | null = null;
    let best = Infinity;
    for (const [node, weight] of dist) {
      if (!used.has(node) && weight < best) {
        best = weight;
        current = node;
      }
    }
    if (!current || best === Infinity) break;
    if (current === to) break;
    used.add(current);
    for (const edge of g[current] ?? []) {
      const alt = best + edge.w;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, current);
      }
    }
    if (used.size > 4000) break;
  }
  const total = dist.get(to);
  if (total == null || !Number.isFinite(total)) return null;
  const path = [to];
  while (path[0] !== from) {
    const previous = prev.get(path[0] ?? "");
    if (!previous) return null;
    path.unshift(previous);
  }
  return { path, dist: total };
}

export function routeBetween(fromId: string, toId: string): RouteResult | null {
  return shortestPath(attachId(fromId), attachId(toId));
}

export function nearestNodeId(point: MapPoint): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const [id, node] of Object.entries(PATH_GRAPH.nodes)) {
    const dx = node.x - point.x;
    const dy = node.y - point.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

export function nearestUndrawn(
  fromId: string,
  drawings: Record<string, unknown>
): { animal: OffdayAnimal; route: RouteResult } | null {
  let best: { animal: OffdayAnimal; route: RouteResult } | null = null;
  let bestD = Infinity;
  for (const animal of ANIMALS) {
    if (drawings[animal.id] || animal.id === fromId) continue;
    const route = routeBetween(fromId, animal.id);
    const dist = route ? route.dist : 9999;
    if (dist < bestD && route) {
      bestD = dist;
      best = { animal, route };
    }
  }
  return best;
}

export function walkMinutes(meters: number): number {
  if (!Number.isFinite(meters) || meters <= 0) return 0;
  return Math.max(1, Math.round(meters / WALK_METERS_PER_MINUTE));
}

function dist(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function rdpSimplify(pts: MapPoint[], epsilon = 0.85): MapPoint[] {
  if (pts.length < 3) return pts.slice();
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = true;
  keep[pts.length - 1] = true;
  const rec = (i0: number, i1: number) => {
    if (i1 <= i0 + 1) return;
    const a = pts[i0];
    const b = pts[i1];
    if (!a || !b) return;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const ab2 = abx * abx + aby * aby || 1e-9;
    let maxD = -1;
    let maxI = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const point = pts[i];
      if (!point) continue;
      const t = Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.y - a.y) * aby) / ab2));
      const d = Math.hypot(point.x - (a.x + t * abx), point.y - (a.y + t * aby));
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxD > epsilon && maxI > 0) {
      keep[maxI] = true;
      rec(i0, maxI);
      rec(maxI, i1);
    }
  };
  rec(0, pts.length - 1);
  return pts.filter((_, index) => keep[index]);
}

function removeSharpReversals(pts: MapPoint[]): MapPoint[] {
  if (pts.length < 3) return pts.slice();
  const pass = (input: MapPoint[], span: number, dotLimit: number) => {
    const out: MapPoint[] = [input[0]!];
    for (let i = 1; i < input.length - 1; i++) {
      const a = out[out.length - 1];
      const b = input[i];
      const c = input[i + 1];
      if (!a || !b || !c) continue;
      const d1 = dist(a, b);
      const d2 = dist(b, c);
      if (d1 < 0.05) continue;
      const ux = (b.x - a.x) / d1;
      const uy = (b.y - a.y) / d1;
      const vlen = dist(b, c) || 1;
      const dot = ux * ((c.x - b.x) / vlen) + uy * ((c.y - b.y) / vlen);
      if (d1 + d2 < span && dot < dotLimit) continue;
      out.push(b);
    }
    out.push(input[input.length - 1]!);
    return out;
  };
  return pass(pass(pts, 6, -0.5), 7, -0.35);
}

function catmullRom(pts: MapPoint[], segments: number): MapPoint[] {
  if (pts.length < 3) return pts.slice();
  const p = [pts[0]!, ...pts, pts[pts.length - 1]!];
  const out: MapPoint[] = [];
  for (let i = 0; i < p.length - 3; i++) {
    const p0 = p[i]!;
    const p1 = p[i + 1]!;
    const p2 = p[i + 2]!;
    const p3 = p[i + 3]!;
    for (let j = 0; j < segments; j++) {
      const t = j / segments;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

export function smoothRoutePoints(pts: MapPoint[]): MapPoint[] {
  if (pts.length < 2) return pts.slice();
  let next = removeSharpReversals(pts);
  next = rdpSimplify(next, 0.85);
  if (next.length < 2) next = pts.slice(0, 2);
  return catmullRom(next, next.length > 40 ? 2 : 3);
}

export type RouteChevron = { x: number; y: number; ang: number };
export type RouteStub = { x1: number; y1: number; x2: number; y2: number };

export type RouteDrawing = {
  d: string;
  points: MapPoint[];
  chevrons: RouteChevron[];
  stubs: RouteStub[];
};

export function drawRoute(pathIds: string[], fromId?: string, toId?: string): RouteDrawing | null {
  const raw = pathIds.map(nodePos).filter((point): point is MapPoint => point != null);
  if (raw.length < 2) return null;
  const points = smoothRoutePoints(raw);
  const d = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ");
  const chevrons: RouteChevron[] = [];
  let total = 0;
  const lengths: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const length = dist(points[i]!, points[i + 1]!);
    lengths.push(length);
    total += length;
  }
  const spacing = Math.max(3.5, total / 10);
  let acc = 0;
  let next = spacing;
  for (let i = 0; i < lengths.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const length = lengths[i] ?? 0;
    while (acc + length >= next && length > 0.001) {
      const t = (next - acc) / length;
      chevrons.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        ang: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
      });
      next += spacing;
    }
    acc += length;
  }
  const stubs: RouteStub[] = [];
  const stub = (from: MapPoint | null, to: MapPoint | null) => {
    if (!from || !to || dist(from, to) < 0.35) return;
    stubs.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y });
  };
  stub(fromId ? nodePos(fromId) : null, points[0] ?? null);
  stub(points[points.length - 1] ?? null, toId ? nodePos(toId) : null);
  return { d, points, chevrons, stubs };
}

function placeName(id: string, locale: "en" | "vi"): string | null {
  const animal = getAnimal(id);
  if (animal) return locale === "vi" ? animal.short.vi : animal.short.en;
  const landmark = LANDMARK_NAMES[id];
  if (landmark) return landmark[locale];
  return null;
}

export function buildTurnSteps(pathIds: string[], totalDist: number, locale: "en" | "vi"): string[] {
  const meters = Math.round(totalDist || 0);
  if (pathIds.length < 2) {
    return [locale === "vi" ? `Đi theo lối đi ~${meters} m` : `Follow the path about ${meters} m`];
  }
  const named: string[] = [];
  for (const id of pathIds) {
    const name = placeName(id, locale);
    if (name) named.push(name);
  }
  const chunks = Math.min(4, Math.max(2, Math.ceil(pathIds.length / 40)));
  const seg = Math.round(meters / chunks);
  const steps = [
    locale === "vi" ? `Đi thẳng ~${seg} m theo lối đi` : `Walk the path about ${seg} m`,
  ];
  for (let k = 0; k < Math.min(2, named.length); k++) {
    const turn = k % 2 === 0;
    const name = named[k];
    steps.push(
      locale === "vi"
        ? `${turn ? "Rẽ trái" : "Rẽ phải"} gần ${name}, đi ~${seg} m`
        : `${turn ? "Turn left" : "Turn right"} near ${name}, then about ${seg} m`
    );
  }
  steps.push(locale === "vi" ? `Đến chuồng đích (~${meters} m)` : `Arrive at the enclosure (~${meters} m)`);
  return steps;
}

export function motionFor(id: string): "bob" | "sway" | "bounce" {
  const motions = ["bob", "sway", "bounce"] as const;
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash + id.charCodeAt(i) * 17) % motions.length;
  return motions[hash] ?? "bob";
}

/** NFC links use the animal id: /offday?tag=voi */
export function defaultTag(id: string): string {
  return id;
}

export function animalForTag(raw: string, nfcById: Record<string, string> = {}): OffdayAnimal | undefined {
  const tag = normalizeTag(raw);
  if (!tag) return undefined;
  const custom = ANIMALS.find((animal) => {
    const codes = [nfcById[animal.id]];
    for (const [alias, target] of Object.entries(ANIMAL_ALIASES)) {
      if (target === animal.id && nfcById[alias]) codes.push(nfcById[alias]);
    }
    return codes.some((code) => code?.trim().toLowerCase() === tag);
  });
  return custom ?? getAnimal(tag);
}

export function normalizeTag(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.includes("tag=")) {
      const url = trimmed.startsWith("http") ? new URL(trimmed) : new URL(trimmed, "https://offday.local");
      const tag = url.searchParams.get("tag");
      if (tag) return tag.trim().toLowerCase();
    }
  } catch {
    /* plain code */
  }
  return trimmed.toLowerCase();
}
