"use client";

/**
 * Browser-side Pilot 01 logger. Safe to call from any Off Day screen.
 * Events stay in localStorage until the server accepts them.
 */
import { getSpot } from "@/data/offday/animals";
import {
  parseEntrySrc,
  parsePilotCode,
  parsePilotGroup,
  type PilotEventInput,
  type PilotEventType,
} from "@/lib/offday/pilot";
import { rememberPilotGroup } from "@/lib/offday/pilot-group";
import { backoffMs, beaconBody, enqueueEvent, flushQueue, readQueue } from "@/lib/offday/pilot-queue";

let started = false;
let flushTimer: number | null = null;
let retryTimer: number | null = null;
let bound = false;

function newId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function postEvents(events: PilotEventInput[]): Promise<boolean> {
  try {
    const res = await fetch("/api/offday/pilot/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function flushNow(): Promise<void> {
  const result = await flushQueue(postEvents);
  if (!result.ok && result.remaining > 0) {
    const attempts = readQueue()[0]?.attempts ?? 1;
    if (retryTimer) window.clearTimeout(retryTimer);
    retryTimer = window.setTimeout(() => void flushNow(), backoffMs(attempts));
  } else if (result.remaining > 0) {
    void flushNow();
  }
}

function beaconFlush(): void {
  const queued = readQueue();
  if (!queued.length) return;
  const body = beaconBody(queued);
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/offday/pilot/events", blob);
      return;
    }
  } catch {
    /* fall through */
  }
  void fetch("/api/offday/pilot/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}

export function pilotLog(
  type: PilotEventType,
  extra: Omit<PilotEventInput, "id" | "type" | "t"> = {}
): void {
  if (typeof window === "undefined") return;
  // Side-by-side versions (/op1, /op2) share this logger: tag each event with the version it came from.
  const variant = /^\/(op\d+)(\/|$)/.exec(window.location.pathname)?.[1];
  const payload = variant ? { ...extra.payload, variant } : extra.payload;
  enqueueEvent({ id: newId(), type, t: Date.now(), ...extra, ...(payload ? { payload } : {}) });
  void flushNow();
}

export function pageLoadMs(): number | null {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.duration > 0) return Math.round(nav.duration);
    if (performance.timing) {
      const t = performance.timing;
      const ms = t.loadEventEnd - t.navigationStart;
      return ms > 0 ? ms : Math.round(performance.now());
    }
  } catch {
    /* ignore */
  }
  return Math.round(performance.now());
}

export async function bindPilotSession(search = window.location.search): Promise<boolean> {
  const params = new URLSearchParams(search);
  const code = parsePilotCode(params.get("p"));
  const group = parsePilotGroup(params.get("g"));
  try {
    const res = await fetch("/api/offday/pilot/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(code ? { code } : {}),
        ...(group ? { group } : {}),
      }),
    });
    bound = res.ok;
    // The server knows the group when the link had none, or this browser forgot it.
    if (res.ok) rememberPilotGroup(((await res.json().catch(() => null)) as { group?: unknown } | null)?.group);
    return bound;
  } catch {
    return false;
  }
}

export function startPilotClient(): () => void {
  if (typeof window === "undefined" || started) return () => undefined;
  started = true;

  const captured = window.location.search;
  rememberPilotGroup(new URLSearchParams(captured).get("g"));
  void bindPilotSession(captured).then((ok) => {
    if (!ok) return;
    const params = new URLSearchParams(captured);
    const tag = params.get("tag");
    const loadMs = pageLoadMs();
    const stationId = tag ? getSpot(tag)?.id ?? tag.trim().toLowerCase() : null;
    if (stationId) {
      pilotLog("station_enter", {
        stationId,
        src: params.get("src") ? parseEntrySrc(params.get("src")) : "unknown",
        step: "station",
        payload: { loadMs },
      });
    } else {
      pilotLog("app_enter", { src: "link", step: "app", payload: { loadMs } });
    }
    void flushNow();
  });

  const onError = (event: ErrorEvent) => {
    pilotLog("client_error", {
      step: "window",
      payload: { message: String(event.message || "error").slice(0, 240) },
    });
  };
  const onReject = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason ?? "unhandledrejection");
    pilotLog("client_error", { step: "unhandledrejection", payload: { message: message.slice(0, 240) } });
  };
  const onOnline = () => void flushNow();
  const onHide = () => {
    if (document.visibilityState === "hidden") beaconFlush();
  };
  const onPageHide = () => beaconFlush();

  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onReject);
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", onPageHide);
  flushTimer = window.setInterval(() => void flushNow(), 8000);

  return () => {
    started = false;
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onReject);
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", onPageHide);
    if (flushTimer) window.clearInterval(flushTimer);
    if (retryTimer) window.clearTimeout(retryTimer);
  };
}

export function pilotSessionBound(): boolean {
  return bound;
}
