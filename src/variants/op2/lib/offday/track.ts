/**
 * GPS track of the visit (Strava-style): every fix while Off Day is open, filtered for noise,
 * kept on this device next to the drawings. Pure helpers here; the recorder hook is in
 * `components/offday/use-track.ts`.
 *
 * A web page only gets GPS while it is open on screen, so the track has gaps when the phone
 * is locked. Gaps over GAP_SEC are not counted as moving time and are not bridged on the map
 * when the visitor jumped far (see `trackSegments`).
 */
export const TRACK_KEY = "taptap_op2_offday_track_v1";

export type TrackPoint = { lat: number; lng: number; t: number; acc: number };
export type OffdayTrack = { startedAt: number; finishedAt: number | null; points: TrackPoint[] };

/** Fixes worse than this are dropped (metres). */
export const MAX_ACCURACY_M = 40;
/** A new point needs this much movement, unless MIN_GAP_MS has passed. */
const MIN_MOVE_M = 5;
const MIN_GAP_MS = 30_000;
/** Faster than this between fixes is a GPS jump in a zoo (m/s). */
const MAX_SPEED = 4.5;
/** Below this the visitor is standing (drawing, looking at animals). */
const MOVING_SPEED = 0.35;
export const GAP_SEC = 120;
/** m/s; faster hops are GPS jumps (or a vehicle), not part of the walk. */
const MAX_WALK_SPEED = 4;
const MAX_POINTS = 6000;

export function emptyTrack(now = Date.now()): OffdayTrack {
  return { startedAt: now, finishedAt: null, points: [] };
}

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function validPoint(p: unknown): p is TrackPoint {
  const q = p as TrackPoint;
  return (
    !!q &&
    Number.isFinite(q.lat) &&
    Number.isFinite(q.lng) &&
    Number.isFinite(q.t) &&
    Number.isFinite(q.acc) &&
    Math.abs(q.lat) <= 90 &&
    Math.abs(q.lng) <= 180
  );
}

export function parseTrack(raw: string | null | undefined): OffdayTrack | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<OffdayTrack> | null;
    if (!v || typeof v !== "object" || !Number.isFinite(v.startedAt)) return null;
    const points = (Array.isArray(v.points) ? v.points : []).filter(validPoint);
    points.sort((a, b) => a.t - b.t);
    return {
      startedAt: Number(v.startedAt),
      finishedAt: Number.isFinite(v.finishedAt) ? Number(v.finishedAt) : null,
      points,
    };
  } catch {
    return null;
  }
}

/** Adds a GPS fix if it is good enough. Returns the same object when the fix is skipped. */
export function addFix(track: OffdayTrack, fix: TrackPoint): OffdayTrack {
  if (track.finishedAt !== null || !validPoint(fix) || fix.acc > MAX_ACCURACY_M) return track;
  const last = track.points[track.points.length - 1];
  if (last) {
    if (fix.t <= last.t) return track;
    const d = haversine(last, fix);
    const dt = (fix.t - last.t) / 1000;
    if (d < MIN_MOVE_M && fix.t - last.t < MIN_GAP_MS) return track;
    // A jump far faster than walking, between close fixes, is noise.
    if (dt < GAP_SEC && d / dt > MAX_SPEED && d > fix.acc + last.acc) return track;
  }
  let points = [...track.points, fix];
  if (points.length > MAX_POINTS) points = points.filter((_, i) => i % 2 === 0 || i === points.length - 1);
  return { ...track, points };
}

export type TrackStats = {
  distanceMeters: number;
  /** First fix to last fix (or to the finish). */
  elapsedSec: number;
  /** Time spent walking: segments faster than a stroll, gaps excluded. */
  movingSec: number;
  /** Seconds per km over moving time; null under 50 m. */
  paceSecPerKm: number | null;
  steps: number;
  points: number;
};

export const STEP_M = 0.75;

export function trackStats(track: OffdayTrack | null): TrackStats {
  const pts = track?.points ?? [];
  let distance = 0;
  let moving = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = haversine(a, b);
    const dt = (b.t - a.t) / 1000;
    // A jump after a GPS gap (phone asleep / app closed) or faster than a run is not walked distance.
    if ((dt > GAP_SEC && d > 60) || (dt > 0 && d / dt > MAX_WALK_SPEED) || (dt <= 0 && d > 30)) continue;
    distance += d;
    if (dt > 0 && dt <= GAP_SEC && d / dt >= MOVING_SPEED) moving += dt;
  }
  const first = pts[0]?.t ?? track?.startedAt ?? 0;
  const lastT = pts[pts.length - 1]?.t ?? first;
  const end = track?.finishedAt && track.finishedAt > lastT ? Math.min(track.finishedAt, lastT + GAP_SEC * 1000) : lastT;
  return {
    distanceMeters: distance,
    elapsedSec: Math.max(0, (end - first) / 1000),
    movingSec: moving,
    paceSecPerKm: distance >= 50 && moving > 0 ? moving / (distance / 1000) : null,
    steps: Math.round(distance / STEP_M),
    points: pts.length,
  };
}

/** "18:20 /km" */
export function paceLabel(secPerKm: number | null): string {
  if (secPerKm === null || !Number.isFinite(secPerKm)) return "—";
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} /km`;
}

/** Splits the track where the visitor jumped (GPS lost while the phone slept). */
export function trackSegments(track: OffdayTrack | null): TrackPoint[][] {
  const out: TrackPoint[][] = [];
  let cur: TrackPoint[] = [];
  for (const p of track?.points ?? []) {
    const last = cur[cur.length - 1];
    if (last && (p.t - last.t) / 1000 > GAP_SEC && haversine(last, p) > 60) {
      if (cur.length) out.push(cur);
      cur = [];
    }
    cur.push(p);
  }
  if (cur.length) out.push(cur);
  return out;
}

export function loadTrack(): OffdayTrack | null {
  if (typeof window === "undefined") return null;
  try {
    return parseTrack(window.localStorage.getItem(TRACK_KEY));
  } catch {
    return null;
  }
}

export function saveTrack(track: OffdayTrack | null): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (track) window.localStorage.setItem(TRACK_KEY, JSON.stringify(track));
    else window.localStorage.removeItem(TRACK_KEY);
    return true;
  } catch {
    return false;
  }
}
