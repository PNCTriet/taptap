/**
 * Off Day shared contract: visitor progress on this device.
 * Same shape as Thư's demo-v5 state (user, drawings, order, visited, onboarded).
 * Keep this file identical across the Off Day PRs. No Supabase writes here:
 * syncing to an account needs a migration that waits for approval.
 */
import { getAnimal } from "@/data/offday/animals";

export const STORAGE_KEY = "taptap_offday_v1";

export type OffdayDrawing = {
  dataUrl: string;
  photoDataUrl?: string;
  filterId?: string;
  frame?: boolean;
  durationSec: number;
  autoSubmit: boolean;
  createdAt: string;
};
export type OffdayState = {
  user: { name: string; email: string } | null;
  drawings: Record<string, OffdayDrawing>;
  order: string[];
  visited: Record<string, string>;
  onboarded: boolean;
};

export function emptyState(): OffdayState {
  return { user: null, drawings: {}, order: [], visited: {}, onboarded: false };
}

/** Parse stored JSON defensively (unknown animals and bad entries are dropped). */
export function parseState(raw: string | null | undefined): OffdayState {
  if (!raw) return emptyState();
  try {
    const s = JSON.parse(raw) as Partial<OffdayState> | null;
    if (!s || typeof s !== "object") return emptyState();
    const drawings: Record<string, OffdayDrawing> = {};
    for (const [id, d] of Object.entries(s.drawings ?? {})) {
      if (!getAnimal(id) || !d || typeof d.dataUrl !== "string") continue;
      drawings[id] = {
        dataUrl: d.dataUrl,
        // "" stands for "same picture as dataUrl", see storedState.
        ...(typeof d.photoDataUrl === "string" ? { photoDataUrl: d.photoDataUrl || d.dataUrl } : {}),
        ...(typeof d.filterId === "string" ? { filterId: d.filterId } : {}),
        ...(typeof d.frame === "boolean" ? { frame: d.frame } : {}),
        durationSec: Number.isFinite(d.durationSec) ? d.durationSec : 0,
        autoSubmit: Boolean(d.autoSubmit),
        createdAt: typeof d.createdAt === "string" ? d.createdAt : new Date(0).toISOString(),
      };
    }
    const order = (Array.isArray(s.order) ? s.order : []).filter(
      (id, i, arr): id is string => typeof id === "string" && Boolean(drawings[id]) && arr.indexOf(id) === i
    );
    for (const id of Object.keys(drawings)) if (!order.includes(id)) order.push(id);
    const visited: Record<string, string> = {};
    for (const [id, at] of Object.entries(s.visited ?? {})) if (getAnimal(id) && typeof at === "string") visited[id] = at;
    const user =
      s.user && typeof s.user === "object" && typeof s.user.name === "string"
        ? { name: s.user.name, email: typeof s.user.email === "string" ? s.user.email : "" }
        : null;
    return { user, drawings, order, visited, onboarded: Boolean(s.onboarded) };
  } catch {
    return emptyState();
  }
}

export function loadState(): OffdayState {
  if (typeof window === "undefined") return emptyState();
  try {
    return parseState(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return emptyState();
  }
}

/** Photo filters give the same picture twice. Browsers keep about 5 MB, so it is written once. */
function storedState(s: OffdayState): OffdayState {
  const drawings = Object.fromEntries(
    Object.entries(s.drawings).map(([id, d]) => [id, d.photoDataUrl === d.dataUrl ? { ...d, photoDataUrl: "" } : d])
  );
  return { ...s, drawings };
}

/** Returns false when the browser refuses to store (quota or private mode). Progress stays in memory. */
export function saveState(s: OffdayState): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(storedState(s)));
    return true;
  } catch {
    return false;
  }
}

/** Pure helper: returns a new state with the drawing added (re-draws keep their first order slot, like the demo). */
export function withDrawing(s: OffdayState, id: string, d: OffdayDrawing): OffdayState {
  return {
    ...s,
    drawings: { ...s.drawings, [id]: d },
    order: s.order.includes(id) ? s.order : [...s.order, id],
    visited: { ...s.visited, [id]: d.createdAt },
  };
}

/** Load, add the drawing, save, and return the new state. */
export function addDrawing(id: string, d: OffdayDrawing): OffdayState {
  const next = withDrawing(loadState(), id, d);
  saveState(next);
  return next;
}

export function resetState(): OffdayState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return emptyState();
}
