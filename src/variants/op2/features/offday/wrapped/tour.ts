import { ANIMALS, TITLES, type OffdayTitle } from "@/variants/op2/data/offday/animals";
import type { LocalizedText } from "@/types/domain";
import type { OffdayState } from "@/variants/op2/lib/offday/state";
import { routeThrough } from "@/variants/op2/features/offday/wrapped/route";
import type { MapPoint as OffdayGraphPoint } from "@/variants/op2/data/offday/path-graph";
import { projectLatLng, type AffineTransform } from "@/variants/op2/features/offday/admin/affine";
import { trackSegments, trackStats, type OffdayTrack } from "@/variants/op2/lib/offday/track";

/** Metres per step, from the Summit Your Drawing demo. */
export const STEP_METERS = 0.75;

export type WrappedTitle = OffdayTitle | {
  id: "explorer";
  name: LocalizedText;
  desc: LocalizedText;
};

const EXPLORER: WrappedTitle = {
  id: "explorer",
  name: { en: "Zoo explorer", vi: "Nhà thám hiểm TCV" },
  desc: { en: "Started the drawing trail", vi: "Đã bắt đầu hành trình vẽ" },
};

export type OffdayTour = {
  distanceMeters: number;
  steps: number;
  count: number;
  averageSeconds: number;
  titles: WrappedTitle[];
  route: OffdayGraphPoint[];
  order: string[];
  /** Real elapsed time from the GPS track; null = estimated from the walking graph. */
  seconds: number | null;
  /** Average moving pace from the GPS track (s/km). */
  paceSecPerKm: number | null;
  /** "gps" when distance (and route, if the map is calibrated) come from the recorded track. */
  source: "gps" | "graph";
};

/** Recorded walk, for a Strava-style recap. */
export type LiveTrack = { track: OffdayTrack | null; affine: AffineTransform | null };

/** Minimum real walk before the recap trusts GPS over the graph estimate. */
const MIN_GPS_METERS = 30;

export function drawingOrder(state: OffdayState): string[] {
  return state.order.filter((id) => Boolean(state.drawings[id]));
}

/** Fast and careful are exclusive. Drawing all 12 can stack on either. */
export function titlesFor(state: OffdayState): { titles: WrappedTitle[]; averageSeconds: number } {
  const drawings = Object.values(state.drawings);
  if (!drawings.length) {
    return { titles: [EXPLORER], averageSeconds: 0 };
  }
  let total = 0;
  let auto = 0;
  for (const drawing of drawings) {
    total += drawing.durationSec || 0;
    if (drawing.autoSubmit) auto += 1;
  }
  const averageSeconds = total / drawings.length;
  const titles: WrappedTitle[] = [];
  if (averageSeconds < TITLES.FAST_AVG_SEC && auto === 0) titles.push(TITLES.FAST);
  else if (averageSeconds >= TITLES.SLOW_AVG_SEC || auto > 0) titles.push(TITLES.SLOW);
  if (drawings.length >= ANIMALS.length) titles.push(TITLES.ALL);
  if (!titles.length) titles.push(EXPLORER);
  return { titles, averageSeconds };
}

/** GPS track as map % (longest-first segments joined), or null when the map is not calibrated. */
export function trackOnMap(track: OffdayTrack | null, affine: AffineTransform | null): OffdayGraphPoint[] | null {
  if (!track || !affine) return null;
  const pts: OffdayGraphPoint[] = [];
  for (const segment of trackSegments(track)) {
    for (const p of segment) {
      const q = projectLatLng(affine, p.lat, p.lng);
      // Fixes far off the drawing (outside the zoo) are left out.
      if (q.mapX < -15 || q.mapX > 115 || q.mapY < -15 || q.mapY > 115) continue;
      pts.push({ x: Math.min(100, Math.max(0, q.mapX)), y: Math.min(100, Math.max(0, q.mapY)) });
    }
  }
  return pts.length > 1 ? pts : null;
}

export function computeTour(state: OffdayState, live?: LiveTrack): OffdayTour {
  const order = drawingOrder(state);
  const routed = routeThrough(order);
  const titled = titlesFor(state);
  const stats = live?.track ? trackStats(live.track) : null;
  const gps = stats !== null && stats.distanceMeters >= MIN_GPS_METERS;
  const walked = gps ? trackOnMap(live!.track, live!.affine) : null;
  const distanceMeters = gps ? stats!.distanceMeters : routed.distanceMeters;
  return {
    distanceMeters,
    steps: Math.round(distanceMeters / STEP_METERS),
    count: Object.keys(state.drawings).length,
    averageSeconds: titled.averageSeconds,
    titles: titled.titles,
    route: walked ?? routed.points,
    order,
    seconds: gps ? stats!.elapsedSec : null,
    paceSecPerKm: gps ? stats!.paceSecPerKm : null,
    source: gps ? "gps" : "graph",
  };
}

export function formatKm(meters: number, locale: "en" | "vi"): string {
  const text = new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(meters / 1000);
  return `${text} km`;
}

export function formatCount(value: number, locale: "en" | "vi"): string {
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(value);
}
