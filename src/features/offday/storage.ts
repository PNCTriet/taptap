/**
 * Off Day local progress (device only). Nothing here touches Supabase; saving
 * drawings to an account is a later PR once anh approves a migration.
 */
import type { Drawing } from "./drawing";
import { findOffDayAnimal } from "./animals";

export const OFFDAY_STORAGE_KEY = "offday:v1";

export interface OffDayState {
  version: 1;
  /** First-scan intro + coach marks were shown (reset brings them back). */
  onboarded: boolean;
  /** Visitor chose to continue without Google sign-in. */
  guest: boolean;
  drawings: Record<string, Drawing>;
  /** Animal ids in the order they were drawn. */
  order: string[];
}

export function createOffDayState(): OffDayState {
  return { version: 1, onboarded: false, guest: false, drawings: {}, order: [] };
}

export function parseOffDayState(raw: string | null | undefined): OffDayState {
  if (!raw) return createOffDayState();
  try {
    const data = JSON.parse(raw) as Partial<OffDayState>;
    if (!data || data.version !== 1 || typeof data.drawings !== "object" || data.drawings === null) {
      return createOffDayState();
    }
    const drawings: Record<string, Drawing> = {};
    for (const [id, d] of Object.entries(data.drawings)) {
      if (!findOffDayAnimal(id) || !d || !Array.isArray(d.strokes)) continue;
      drawings[id] = {
        animalId: id,
        strokes: d.strokes.filter((s) => s && Array.isArray(s.points)),
        seconds: Number.isFinite(d.seconds) ? d.seconds : 0,
        autoSubmitted: Boolean(d.autoSubmitted),
        createdAt: typeof d.createdAt === "string" ? d.createdAt : new Date(0).toISOString(),
      };
    }
    const order = (Array.isArray(data.order) ? data.order : []).filter(
      (id, i, arr) => typeof id === "string" && drawings[id] && arr.indexOf(id) === i
    );
    for (const id of Object.keys(drawings)) if (!order.includes(id)) order.push(id);
    return { version: 1, onboarded: Boolean(data.onboarded), guest: Boolean(data.guest), drawings, order };
  } catch {
    return createOffDayState();
  }
}

export function saveDrawing(state: OffDayState, drawing: Drawing): OffDayState {
  const order = state.order.filter((id) => id !== drawing.animalId);
  order.push(drawing.animalId);
  return { ...state, drawings: { ...state.drawings, [drawing.animalId]: drawing }, order };
}

export function loadOffDayState(): OffDayState {
  if (typeof window === "undefined") return createOffDayState();
  try {
    return parseOffDayState(window.localStorage.getItem(OFFDAY_STORAGE_KEY));
  } catch {
    return createOffDayState();
  }
}

export function persistOffDayState(state: OffDayState): void {
  try {
    window.localStorage.setItem(OFFDAY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: progress stays in memory */
  }
}
