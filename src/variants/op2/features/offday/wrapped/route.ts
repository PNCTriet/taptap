/**
 * Shortest paths on the illustrated-map graph. Weights stay in the demo's
 * own units (treated as metres by the tour summary).
 */
import { getAnimal } from "@/variants/op2/data/offday/animals";
import { PATH_GRAPH, type MapPoint as OffdayGraphPoint } from "@/variants/op2/data/offday/path-graph";
import { OFFDAY_LANDMARKS } from "@/variants/op2/features/offday/wrapped/landmarks";

type Adj = Map<string, Array<{ to: string; w: number }>>;

let graph: Adj | null = null;

function adjacency(): Adj {
  if (graph) return graph;
  const built: Adj = new Map();
  const add = (from: string, to: string, weight: number) => {
    const list = built.get(from) ?? [];
    list.push({ to, w: weight });
    built.set(from, list);
  };
  for (const edge of PATH_GRAPH.edges) {
    add(edge[0], edge[1], edge[2]);
    add(edge[1], edge[0], edge[2]);
  }
  graph = built;
  return built;
}

export function nodePosition(id: string): OffdayGraphPoint | null {
  const node = PATH_GRAPH.nodes[id];
  if (node) return { x: node.x, y: node.y };
  const animal = getAnimal(id);
  if (animal) return { x: animal.cell.x, y: animal.cell.y };
  const landmark = OFFDAY_LANDMARKS.find((item) => item.id === id);
  if (landmark) return { x: landmark.x, y: landmark.y };
  return null;
}

function attachId(id: string): string {
  return PATH_GRAPH.animalSnap[id]?.attach ?? id;
}

export function shortestPath(
  from: string,
  to: string
): { path: string[]; dist: number } | null {
  if (from === to) return { path: [from], dist: 0 };
  const links = adjacency();
  if (!links.has(from)) return null;
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const open = new Set<string>();
  for (const id of links.keys()) {
    dist.set(id, Number.POSITIVE_INFINITY);
    open.add(id);
  }
  dist.set(from, 0);

  while (open.size) {
    let current: string | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const id of open) {
      const weight = dist.get(id) ?? Number.POSITIVE_INFINITY;
      if (weight < best) {
        best = weight;
        current = id;
      }
    }
    if (current === null || !Number.isFinite(best)) break;
    open.delete(current);
    if (current === to) break;
    for (const edge of links.get(current) ?? []) {
      const next = (dist.get(current) ?? Number.POSITIVE_INFINITY) + edge.w;
      if (next < (dist.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        dist.set(edge.to, next);
        prev.set(edge.to, current);
        open.add(edge.to);
      }
    }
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

export function routeBetween(
  fromId: string,
  toId: string
): { path: string[]; dist: number } | null {
  return shortestPath(attachId(fromId), attachId(toId));
}

function catmullRom(points: OffdayGraphPoint[], segments: number): OffdayGraphPoint[] {
  if (points.length < 2) return points.slice();
  if (points.length === 2) return points.slice();
  const padded = [points[0]!, ...points, points[points.length - 1]!];
  const out: OffdayGraphPoint[] = [];
  for (let i = 0; i < padded.length - 3; i++) {
    const p0 = padded[i]!;
    const p1 = padded[i + 1]!;
    const p2 = padded[i + 2]!;
    const p3 = padded[i + 3]!;
    for (let j = 0; j < segments; j++) {
      const t = j / segments;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x:
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y:
          0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

function pointDistance(a: OffdayGraphPoint, b: OffdayGraphPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function rdp(points: OffdayGraphPoint[], epsilon: number): OffdayGraphPoint[] {
  if (points.length < 3) return points.slice();
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const walk = (start: number, end: number) => {
    if (end <= start + 1) return;
    const a = points[start]!;
    const b = points[end]!;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const ab2 = abx * abx + aby * aby || 1e-9;
    let maxD = -1;
    let maxI = -1;
    for (let i = start + 1; i < end; i++) {
      const point = points[i]!;
      const px = point.x - a.x;
      const py = point.y - a.y;
      const t = Math.max(0, Math.min(1, (px * abx + py * aby) / ab2));
      const cx = a.x + t * abx;
      const cy = a.y + t * aby;
      const d = Math.hypot(point.x - cx, point.y - cy);
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxD > epsilon && maxI > 0) {
      keep[maxI] = true;
      walk(start, maxI);
      walk(maxI, end);
    }
  };
  walk(0, points.length - 1);
  return points.filter((_, index) => keep[index]);
}

function removeSharpReversals(points: OffdayGraphPoint[]): OffdayGraphPoint[] {
  if (points.length < 3) return points.slice();
  const pass = (source: OffdayGraphPoint[], span: number, dotLimit: number) => {
    const out: OffdayGraphPoint[] = [source[0]!];
    for (let i = 1; i < source.length - 1; i++) {
      const a = out[out.length - 1]!;
      const b = source[i]!;
      const c = source[i + 1]!;
      const d1 = pointDistance(a, b);
      const d2 = pointDistance(b, c);
      if (d1 < 0.05) continue;
      const ux = (b.x - a.x) / d1;
      const uy = (b.y - a.y) / d1;
      const vlen = pointDistance(b, c) || 1;
      const vx = (c.x - b.x) / vlen;
      const vy = (c.y - b.y) / vlen;
      const dot = ux * vx + uy * vy;
      if (d1 + d2 < span && dot < dotLimit) continue;
      out.push(b);
    }
    out.push(source[source.length - 1]!);
    return out;
  };
  return pass(pass(points, 6, -0.5), 7, -0.35);
}

/** Light smoother from the demo: drop hairpins, simplify, then Catmull-Rom. */
export function smoothRoutePoints(points: OffdayGraphPoint[]): OffdayGraphPoint[] {
  if (points.length < 2) return points.slice();
  let next = removeSharpReversals(points);
  next = rdp(next, 0.85);
  if (next.length < 2) next = points.slice(0, 2);
  return catmullRom(next, next.length > 40 ? 2 : 3);
}

const MISSING_LEG_METERS = 120;

/** Route from Gate A through the drawn enclosures, in visit order. */
export function routeThrough(order: string[]): {
  points: OffdayGraphPoint[];
  distanceMeters: number;
} {
  if (!order.length) return { points: [], distanceMeters: 0 };
  const stops = ["cong-a", ...order];
  let distanceMeters = 0;
  const raw: OffdayGraphPoint[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const from = stops[i];
    const to = stops[i + 1];
    if (!from || !to) continue;
    const leg = routeBetween(from, to);
    distanceMeters += leg ? leg.dist : MISSING_LEG_METERS;
    const segment = leg ? leg.path : [from, to];
    for (const id of segment) {
      const point = nodePosition(id);
      if (!point) continue;
      const last = raw[raw.length - 1];
      if (!last || last.x !== point.x || last.y !== point.y) raw.push(point);
    }
  }
  return { points: smoothRoutePoints(raw), distanceMeters };
}
