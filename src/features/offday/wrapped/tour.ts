import { ANIMALS, TITLES, type OffdayTitle } from "@/data/offday/animals";
import type { LocalizedText } from "@/types/domain";
import type { OffdayState } from "@/lib/offday/state";
import { routeThrough } from "@/features/offday/wrapped/route";
import type { MapPoint as OffdayGraphPoint } from "@/data/offday/path-graph";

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
};

export function drawingOrder(state: OffdayState): string[] {
  return state.order.filter((id) => Boolean(state.drawings[id]));
}

/** Fast and careful are exclusive. Drawing all 15 can stack on either. */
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

export function computeTour(state: OffdayState): OffdayTour {
  const order = drawingOrder(state);
  const routed = routeThrough(order);
  const titled = titlesFor(state);
  return {
    distanceMeters: routed.distanceMeters,
    steps: Math.round(routed.distanceMeters / STEP_METERS),
    count: Object.keys(state.drawings).length,
    averageSeconds: titled.averageSeconds,
    titles: titled.titles,
    route: routed.points,
    order,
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
