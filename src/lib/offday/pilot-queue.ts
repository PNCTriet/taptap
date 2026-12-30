/**
 * Persistent client queue for Pilot 01 events. Survives NFC reloads and weak 4G.
 * Uses localStorage (IndexedDB is unnecessary for this volume). Each event has a
 * client-generated id; the server ignores duplicates.
 */
import { dedupeEvents, type PilotEventInput } from "@/lib/offday/pilot";

export const PILOT_QUEUE_KEY = "taptap_offday_pilot_queue_v1";
const MAX_QUEUE = 500;
const BATCH = 40;

export type QueuedPilotEvent = PilotEventInput & { attempts: number };

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function storage(): StorageLike | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readQueue(store: StorageLike | null = storage()): QueuedPilotEvent[] {
  if (!store) return [];
  try {
    const raw = store.getItem(PILOT_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is QueuedPilotEvent => {
      return Boolean(item && typeof item === "object" && typeof (item as QueuedPilotEvent).id === "string" && typeof (item as QueuedPilotEvent).type === "string");
    });
  } catch {
    return [];
  }
}

export function writeQueue(events: readonly QueuedPilotEvent[], store: StorageLike | null = storage()): void {
  if (!store) return;
  try {
    store.setItem(PILOT_QUEUE_KEY, JSON.stringify(events.slice(-MAX_QUEUE)));
  } catch {
    /* quota: keep going in memory on the next enqueue attempt */
  }
}

export function enqueueEvent(event: PilotEventInput, store: StorageLike | null = storage()): QueuedPilotEvent[] {
  const next = dedupeEvents([...readQueue(store), { ...event, attempts: 0 }]);
  writeQueue(next, store);
  return next;
}

export function ackEvents(ids: readonly string[], store: StorageLike | null = storage()): QueuedPilotEvent[] {
  const drop = new Set(ids);
  const next = readQueue(store).filter((event) => !drop.has(event.id));
  writeQueue(next, store);
  return next;
}

export function bumpAttempts(ids: readonly string[], store: StorageLike | null = storage()): QueuedPilotEvent[] {
  const bump = new Set(ids);
  const next = readQueue(store).map((event) => (bump.has(event.id) ? { ...event, attempts: event.attempts + 1 } : event));
  writeQueue(next, store);
  return next;
}

export function backoffMs(attempts: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(0, attempts));
}

export type FlushResult = { sent: number; remaining: number; ok: boolean };

export async function flushQueue(
  post: (events: PilotEventInput[]) => Promise<boolean>,
  store: StorageLike | null = storage()
): Promise<FlushResult> {
  const queued = readQueue(store);
  if (!queued.length) return { sent: 0, remaining: 0, ok: true };
  const batch = queued.slice(0, BATCH);
  const payload = batch.map((event) => ({
    id: event.id,
    type: event.type,
    t: event.t,
    ...(event.stationId ? { stationId: event.stationId } : {}),
    ...(event.src ? { src: event.src } : {}),
    ...(event.step ? { step: event.step } : {}),
    ...(event.payload ? { payload: event.payload } : {}),
  }));
  let ok = false;
  try {
    ok = await post(payload);
  } catch {
    ok = false;
  }
  if (ok) {
    const remaining = ackEvents(
      batch.map((event) => event.id),
      store
    );
    return { sent: batch.length, remaining: remaining.length, ok: true };
  }
  const remaining = bumpAttempts(
    batch.map((event) => event.id),
    store
  );
  return { sent: 0, remaining: remaining.length, ok: false };
}

export function beaconBody(events: readonly PilotEventInput[]): string {
  return JSON.stringify({ events: events.slice(0, BATCH) });
}
