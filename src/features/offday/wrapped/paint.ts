import { ANIMALS, getAnimal } from "@/data/offday/animals";
import { cellPosition, MAP_ASPECT, MAP_IMAGE, pickMotion, type Motion } from "@/lib/offday/map";
import { isBlankDrawing } from "@/lib/offday/drawing";
import type { OffdayState } from "@/lib/offday/state";
import { wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import { computeTour, type OffdayTour } from "@/features/offday/wrapped/tour";

/**
 * Wrapped downloads, redrawn to WIREFRAME v2 (Thư, demo 7 round 2): the v2
 * logo spot (155,57 92×42), 24px titles, her exported stats box and
 * hand-drawn recap frame, #1d1b20 text. No UI buttons in the file.
 */
export type WrappedKind = "map" | "show" | "badge";

export const FRAME_W = 402;
export const FRAME_H = 874;
/** Export pixels per frame px (603×1311). */
export const EXPORT_SCALE = 1.5;
export const EXPORT_WIDTH = Math.round(FRAME_W * EXPORT_SCALE);
export const EXPORT_HEIGHT = Math.round(FRAME_H * EXPORT_SCALE);
export const MAP_SRC = MAP_IMAGE;
export const INK = "#1d1b20";
export const DURATION_S: Record<WrappedKind, number> = { map: 7.5, show: 7, badge: 5 };
/** Point in each animation shown in the still image. */
export const STILL_T: Record<WrappedKind, number> = { map: 99, show: 2.3, badge: 0.62 };
export const FILE_STEM: Record<WrappedKind, string> = { map: "offday-hanh-trinh", show: "offday-bo-suu-tap", badge: "offday-huy-hieu" };

const MAP_W = 864;
const MAP_H = MAP_W / MAP_ASPECT;
const FONT = '"Quicksand", system-ui, sans-serif';
/** Recap map window inside rm_frame.svg (frame 20,296 363×452; inner 16,16 331×420, r34). */
export const RM = { x: 36, y: 312, w: 331, h: 420, r: 34 };

export type ExportAssets = {
  tour: OffdayTour;
  logo: HTMLImageElement | null;
  stats: HTMLImageElement | null;
  frame: HTMLImageElement | null;
  map: HTMLImageElement | null;
  images: Record<string, HTMLImageElement>;
};

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

export async function loadExportAssets(state: OffdayState): Promise<ExportAssets> {
  try {
    await document.fonts?.load(`700 20px ${FONT}`);
    await document.fonts?.ready;
  } catch {
    // Canvas falls back to the system font.
  }
  const [logo, stats, frame, map] = await Promise.all([
    loadImage("/offday/v2/logo.png"),
    loadImage("/offday/v2/stats.svg"),
    loadImage("/offday/v2/rm_frame.svg"),
    loadImage(MAP_SRC),
  ]);
  const images: Record<string, HTMLImageElement> = {};
  await Promise.all(
    Object.entries(state.drawings).map(async ([id, drawing]) => {
      if (!drawing?.dataUrl || isBlankDrawing(drawing.dataUrl)) return;
      const image = await loadImage(drawing.dataUrl);
      if (image) images[id] = image;
    })
  );
  return { tour: computeTour(state), logo, stats, frame, map, images };
}

/** Walking time shown on the recap (≈ 80 m per minute, like the demo; not GPS). */
export function walkSeconds(meters: number): number {
  return (meters / 80) * 60;
}

export function hms(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function kmLabel(meters: number): string {
  return `${(meters / 1000).toFixed(2)} km`;
}

export function easeInOut(u: number): number {
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

type Pt = { x: number; y: number };

/** Route as map px, with cumulative lengths. */
export function routeTrack(tour: OffdayTour) {
  const pts = tour.route.map((p) => ({ x: (p.x / 100) * MAP_W, y: (p.y / 100) * MAP_H }));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  return { pts, cum, len: cum[cum.length - 1] ?? 0 };
}

export function posAtLen(track: ReturnType<typeof routeTrack>, d: number): Pt {
  const { pts, cum } = track;
  if (pts.length === 0) return { x: MAP_W / 2, y: MAP_H / 2 };
  if (pts.length === 1) return pts[0]!;
  let i = 1;
  while (i < cum.length - 1 && cum[i]! < d) i++;
  const a = pts[i - 1]!;
  const b = pts[i]!;
  const f = Math.max(0, Math.min(1, (d - cum[i - 1]!) / Math.max(1e-6, cum[i]! - cum[i - 1]!)));
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/**
 * Part of the map shown in the recap window: the whole route and every drawn
 * enclosure, padded, at the window's aspect, kept inside the map.
 */
export function recapView(tour: OffdayTour): { x: number; y: number; w: number; h: number } {
  const pts: Pt[] = tour.route.map((p) => ({ x: (p.x / 100) * MAP_W, y: (p.y / 100) * MAP_H }));
  for (const id of tour.order) {
    const animal = getAnimal(id);
    if (!animal) continue;
    const c = cellPosition(animal);
    pts.push({ x: (c.x / 100) * MAP_W, y: (c.y / 100) * MAP_H });
  }
  const aspect = RM.w / RM.h;
  if (pts.length === 0) {
    const h = MAP_H;
    const w = h * aspect;
    return { x: (MAP_W - w) / 2, y: 0, w, h };
  }
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs) - 70;
  let x1 = Math.max(...xs) + 70;
  let y0 = Math.min(...ys) - 90;
  let y1 = Math.max(...ys) + 60;
  let w = Math.max(x1 - x0, MAP_W * 0.45);
  let h = Math.max(y1 - y0, w / aspect);
  w = Math.max(w, h * aspect);
  h = w / aspect;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  x0 = cx - w / 2;
  y0 = cy - h / 2;
  // Never wider/taller than needed to show the whole map; then keep it on the map.
  if (w > MAP_W && h > MAP_H) {
    const k = Math.max(MAP_W / w, MAP_H / h);
    w *= k;
    h *= k;
  }
  x0 = w >= MAP_W ? (MAP_W - w) / 2 : Math.max(0, Math.min(MAP_W - w, x0));
  y0 = h >= MAP_H ? (MAP_H - h) / 2 : Math.max(0, Math.min(MAP_H - h, y0));
  x1 = x0 + w;
  y1 = y0 + h;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color = INK) {
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(value, x, y);
}

function wrapText(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, width: number, size: number, lineHeight: number) {
  ctx.font = `700 ${size}px ${FONT}`;
  let line = "";
  let yy = y;
  for (const word of value.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      text(ctx, line, x, yy, size);
      yy += lineHeight;
      line = word;
    } else line = next;
  }
  if (line) text(ctx, line, x, yy, size);
}

/** Idle motion of a drawing, in px and radians (bounce / spin / side to side, as on the map). */
export function motionAt(kind: Motion, t: number, amp = 1): { x: number; y: number; rot: number } {
  const TP = Math.PI * 2;
  if (kind === "bounce") return { x: 0, y: -Math.abs(Math.sin((Math.PI * t) / 0.55)) * 36 * amp, rot: 0 };
  if (kind === "sway") return { x: Math.sin((TP * t) / 1.2) * 16 * amp, y: 0, rot: Math.sin((TP * t) / 1.2) * 0.09 };
  return { x: 0, y: Math.sin((TP * t) / 1.1) * 10 * amp, rot: 0 };
}

function drawContain(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.min(w / image.width, h / image.height);
  const dw = image.width * k;
  const dh = image.height * k;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function head(ctx: CanvasRenderingContext2D, assets: ExportAssets, title?: string, title2?: string) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  if (assets.logo) drawContain(ctx, assets.logo, 155, 57, 92, 42);
  if (title) text(ctx, title, FRAME_W / 2, 138, 24);
  if (title2) text(ctx, title2, FRAME_W / 2, 168, 24);
}

/** Recap map window: map, the walked part of the route, drawings as they are reached, blue dot. */
export function paintRecapMap(ctx: CanvasRenderingContext2D, assets: ExportAssets, u: number, box = RM) {
  const tour = assets.tour;
  const track = routeTrack(tour);
  const view = recapView(tour);
  const sc = box.w / view.w;
  const at = (p: Pt) => ({ x: box.x + (p.x - view.x) * sc, y: box.y + (p.y - view.y) * sc });
  ctx.save();
  roundedRect(ctx, box.x, box.y, box.w, box.h, box.r);
  ctx.clip();
  ctx.fillStyle = "#fff";
  ctx.fillRect(box.x, box.y, box.w, box.h);
  if (assets.map) ctx.drawImage(assets.map, box.x - view.x * sc, box.y - view.y * sc, MAP_W * sc, MAP_H * sc);
  const lim = u * track.len;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (track.pts.length > 1) {
    for (const [color, width] of [["#fff", 5], ["#111", 2.6]] as const) {
      ctx.beginPath();
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      const p0 = at(track.pts[0]!);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < track.pts.length; i++) {
        if (track.cum[i]! > lim) {
          const q = at(posAtLen(track, lim));
          ctx.lineTo(q.x, q.y);
          break;
        }
        const p = at(track.pts[i]!);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }
  const n = Math.max(1, tour.order.length);
  tour.order.forEach((id, i) => {
    const animal = getAnimal(id);
    const image = assets.images[id];
    if (!animal || !image) return;
    const c = cellPosition(animal);
    const p = at({ x: (c.x / 100) * MAP_W, y: (c.y / 100) * MAP_H });
    const size = 38;
    const reached = u >= 1 || (i + 0.5) / n <= u;
    ctx.save();
    ctx.globalAlpha = reached ? 1 : 0.15;
    drawContain(ctx, image, p.x - size / 2, p.y - size * 0.92, size, size);
    ctx.restore();
  });
  if (track.pts.length) {
    const me = at(posAtLen(track, lim));
    ctx.beginPath();
    ctx.arc(me.x, me.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#2d7ff9";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
  }
  ctx.restore();
}

/** Recap stats at progress u (0..1). */
export function recapStats(tour: OffdayTour, u: number) {
  const n = tour.order.length;
  const reached = u >= 1 ? tour.count : Math.min(n, Math.floor(u * n + 0.5));
  return {
    km: kmLabel(tour.distanceMeters * u),
    time: hms(walkSeconds(tour.distanceMeters) * u),
    pens: `${reached}/${ANIMALS.length}`,
  };
}

/**
 * One frame of a download, in 402×874 frame units (the caller scales the
 * context). t = seconds since the start of the animation.
 */
export function paintExportFrame(
  ctx: CanvasRenderingContext2D,
  kind: WrappedKind,
  state: OffdayState,
  assets: ExportAssets,
  locale: WrappedLocale,
  t: number,
  name: string
) {
  const copy = wrappedCopy(locale);
  ctx.save();
  if (kind === "map") {
    head(ctx, assets, copy.journeyTitle);
    const u = easeInOut(Math.min(1, t / 6));
    if (assets.stats) ctx.drawImage(assets.stats, 20, 184, 363, 83);
    const s = recapStats(assets.tour, u);
    [[copy.walked, s.km], [copy.time, s.time], [copy.enclosures, s.pens]].forEach(([label, value], i) => {
      const cx = [72, 199, 328][i]!;
      text(ctx, label!, cx, 211, 14);
      text(ctx, value!, cx, 231, 14);
    });
    if (assets.frame) ctx.drawImage(assets.frame, 20, 296, 363, 452);
    paintRecapMap(ctx, assets, u);
  } else if (kind === "show") {
    head(ctx, assets, copy.collectionTitle1, copy.collectionTitle2);
    const list = assets.tour.order.filter((id) => assets.images[id] && getAnimal(id));
    const cell = 96;
    const gx = [30, 153, 276];
    const rows = Math.ceil(list.length / 3);
    const rowH = rows > 4 ? Math.floor(560 / rows) : 150;
    list.forEach((id, i) => {
      const animal = getAnimal(id)!;
      const image = assets.images[id]!;
      const x = gx[i % 3]!;
      const y = 207 + Math.floor(i / 3) * rowH;
      const pop = Math.min(1, Math.max(0, (t - i * 0.12) / 0.5));
      const scale = pop < 1 ? 0.4 + 0.6 * (1 - Math.pow(1 - pop, 3)) : 1;
      const mo = t > 2.4 ? motionAt(pickMotion(id), t - 2.4, 0.55) : { x: 0, y: 0, rot: 0 };
      ctx.save();
      ctx.globalAlpha = pop;
      ctx.translate(x + cell / 2 + mo.x, y + cell / 2 + mo.y);
      ctx.rotate(mo.rot);
      ctx.scale(scale, scale);
      drawContain(ctx, image, -cell / 2, -cell / 2, cell, cell);
      ctx.restore();
      text(ctx, animal.short[locale], x + cell / 2, y + cell + 20, 13);
    });
  } else {
    head(ctx, assets);
    text(ctx, copy.youAre, FRAME_W / 2, 138, 24);
    text(ctx, name || copy.namePlaceholder, FRAME_W / 2, 163, 24, name ? INK : "#b9b9b9");
    ctx.fillStyle = INK;
    ctx.fillRect(119, 178, 164, 2);
    const mo = t > 0.6 ? motionAt("bounce", t - 0.6, 0.6) : { x: 0, y: 0, rot: 0 };
    const sc = t < 0.65 ? 0.55 + 0.5 * Math.min(1, t / 0.39) : 1;
    ctx.save();
    ctx.translate(FRAME_W / 2 + mo.x, 405 + mo.y);
    ctx.scale(sc, sc);
    ctx.rotate(t > 0.6 ? Math.sin((t - 0.6) * 4) * 0.035 : 0);
    ctx.fillStyle = "#d9d9d9";
    ctx.fillRect(-150, -198, 300, 396);
    ctx.restore();
    const title = assets.tour.titles[0];
    if (title) {
      text(ctx, title.name[locale], FRAME_W / 2, 649, 24);
      wrapText(ctx, title.desc[locale], FRAME_W / 2, 691, 298, 24, 30);
    }
  }
  ctx.restore();
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/jpeg", quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("image"));
    }, type, quality);
  });
}

export function pickRecorderMime(): { mime: string; ext: "mp4" | "webm" } {
  const types = [
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  if (typeof MediaRecorder === "undefined") return { mime: "", ext: "webm" };
  for (const type of types) {
    if (MediaRecorder.isTypeSupported(type)) {
      return { mime: type, ext: type.includes("mp4") ? "mp4" : "webm" };
    }
  }
  return { mime: "", ext: "webm" };
}
