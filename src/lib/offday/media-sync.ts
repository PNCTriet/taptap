/**
 * Sends a signed-in visitor's or a Pilot 01 guest's drawings / photos and progress to the server
 * (private storage) so the organisers can review a test day. Each drawing is sent once (remembered
 * on this device), including drawings made before this existed: they go up the next time the app is opened.
 */
import type { OffdayState } from "@/lib/offday/state";

const SENT_KEY = "taptap_offday_media_sent_v1";

function sentSet(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function remember(set: Set<string>) {
  try {
    window.localStorage.setItem(SENT_KEY, JSON.stringify([...set].slice(-500)));
  } catch {
    /* storage full: it will just be sent again */
  }
}

async function post(body: unknown): Promise<number> {
  try {
    const res = await fetch("/api/offday/media", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return res.status;
  } catch {
    return 0;
  }
}

let running = false;
export async function syncMedia(state: OffdayState): Promise<void> {
  if (running || typeof window === "undefined") return;
  running = true;
  try {
    const sent = sentSet();
    for (const [animalId, d] of Object.entries(state.drawings)) {
      const key = `${animalId}:${d.createdAt}`;
      if (sent.has(key)) continue;
      const status = await post({
        kind: "drawing",
        animalId,
        drawing: {
          dataUrl: d.dataUrl,
          ...(d.photoDataUrl ? { photoDataUrl: d.photoDataUrl } : {}),
          ...(d.filterId ? { filterId: d.filterId } : {}),
          durationSec: d.durationSec,
          autoSubmit: d.autoSubmit,
          createdAt: d.createdAt,
        },
      });
      if (status === 401 || status === 503) return; // signed out or no store: try again next time
      if (status === 200 || status === 400) {
        sent.add(key); // 400 = too big / bad data: do not retry forever
        remember(sent);
      }
    }
    const stateKey = `state:${state.order.join(",")}:${Object.keys(state.visited).length}`;
    if (!sent.has(stateKey) && (state.order.length || Object.keys(state.visited).length)) {
      const status = await post({ kind: "state", order: state.order, visited: state.visited });
      if (status === 200) {
        sent.add(stateKey);
        remember(sent);
      }
    }
  } finally {
    running = false;
  }
}
