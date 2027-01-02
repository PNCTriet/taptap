import { getAnimal } from "@/variants/op2/data/offday/animals";
import { hintPaths } from "@/variants/op2/features/offday/wrapped/hints";
import { emptyState, type OffdayDrawing, type OffdayState } from "@/variants/op2/lib/offday/state";

/**
 * Original doodles for the sample day. Elephant and lion are not in
 * FREE_GUIDE_IDS, so their stock hint paths are never traced.
 */
const SAMPLE_DOODLES: Record<string, string[]> = {
  voi: [
    "M 96 290 C 70 170 190 100 280 140 C 360 80 470 120 490 240 C 540 210 555 300 490 360 C 410 430 170 430 110 360 C 60 320 70 310 96 290 Z",
    "M 250 145 C 230 70 320 45 335 140",
    "M 130 250 C 50 290 40 370 100 385",
    "M 170 360 L 155 470 M 250 385 L 240 480 M 360 375 L 375 480 M 440 350 L 470 470",
    "M 210 230 a 7 7 0 1 0 0.2 0",
  ],
  sutu: [
    "M 256 170 m -78 0 a 78 62 0 1 0 156 0 a 78 62 0 1 0 -156 0",
    "M 190 130 L 165 70 M 235 110 L 225 55 M 290 105 L 305 50 M 340 135 L 385 75 M 165 175 L 120 125",
    "M 190 250 C 160 310 175 370 235 390 L 350 380 C 420 360 435 280 385 245 Z",
    "M 225 390 L 210 480 M 290 385 L 295 490 M 350 375 L 375 475",
    "M 390 270 C 460 295 475 380 425 400",
    "M 225 185 a 6 6 0 1 0 0.2 0 M 305 185 a 6 6 0 1 0 0.2 0",
  ],
};

/**
 * In-memory sample day used when nothing has been drawn yet.
 * It is not written to localStorage, so a real visit from the artboard
 * is never overwritten.
 */
const DEMO_STOPS: Array<{ id: string; durationSec: number; at: string }> = [
  { id: "huou", durationSec: 18, at: "2026-11-15T02:08:00.000Z" },
  { id: "voi", durationSec: 20, at: "2026-11-15T02:24:00.000Z" },
  { id: "tegiac", durationSec: 16, at: "2026-11-15T02:40:00.000Z" },
];

function hash(id: string): number {
  let value = 2166136261;
  for (let i = 0; i < id.length; i++) {
    value ^= id.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function samplePaths(id: string): string[] {
  const animal = getAnimal(id);
  const hints = animal ? hintPaths(animal) : [];
  if (hints.length) return hints;
  return SAMPLE_DOODLES[id] ?? [];
}

/** Childlike ink as a PNG data URL. Uses a free hint, or an original doodle. */
export function renderSamplePng(id: string): string {
  const paths = samplePaths(id);
  if (!paths.length || typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 6;
  const margin = 18;
  const scale = (320 - margin * 2) / 512;
  const rand = mulberry32(hash(id));
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "512");
  svg.setAttribute("height", "512");
  svg.setAttribute("viewBox", "0 0 512 512");
  svg.style.position = "absolute";
  svg.style.left = "-9999px";
  document.body.appendChild(svg);
  try {
    for (const d of paths) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
      let length = 0;
      try {
        length = path.getTotalLength();
      } catch {
        length = 0;
      }
      if (length < 2) continue;
      const steps = Math.max(28, Math.floor(length / 8));
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const point = path.getPointAtLength((i / steps) * length);
        const x = margin + point.x * scale + (rand() - 0.5) * 1.8;
        const y = margin + point.y * scale + (rand() - 0.5) * 1.8;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } finally {
    svg.remove();
  }
  return canvas.toDataURL("image/png");
}

export function demoVisitState(): OffdayState {
  const state = emptyState();
  state.user = { name: "Demo", email: "demo@offday.local" };
  state.onboarded = true;
  for (const stop of DEMO_STOPS) {
    const drawing: OffdayDrawing = {
      dataUrl: renderSamplePng(stop.id),
      durationSec: stop.durationSec,
      autoSubmit: false,
      createdAt: stop.at,
    };
    state.drawings[stop.id] = drawing;
    state.order.push(stop.id);
    state.visited[stop.id] = stop.at;
  }
  return state;
}

export function visitOrDemo(saved: OffdayState): OffdayState {
  if (Object.keys(saved.drawings).length > 0) return saved;
  return demoVisitState();
}
