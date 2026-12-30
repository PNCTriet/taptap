import { ANIMALS, getAnimal } from "@/data/offday/animals";
import { FRAMES } from "@/data/offday/nhi-art";
import { cellPosition, MAP_H, MAP_IMAGE, MAP_W } from "@/lib/offday/map";
import { isBlankDrawing } from "@/lib/offday/drawing";
import { INK, NHI_FONT, YELLOW, loadImg, loadNhiFont, stickerSrc } from "@/lib/offday/nhi-filters";
import type { OffdayState } from "@/lib/offday/state";
import { computeTour, type LiveTrack, type OffdayTour } from "@/features/offday/wrapped/tour";

/**
 * Recap cards from Nhi's 2112.ai, artboards 9 to 11, in artboard units. The same painter draws the
 * card on screen and in the downloads, where the logo sits above it on a 9:16 page.
 */
export type WrappedKind = "map" | "badge" | "show";

export const CARD = FRAMES.recap;
/** Download page, in artboard units (9:16). */
const PAGE_W = 440;
const PAGE_H = (PAGE_W * 16) / 9;
export const IMAGE_WIDTH = 1080;
export const VIDEO_WIDTH = 720;
export const MAP_SRC = MAP_IMAGE;
export const DURATION_S: Record<WrappedKind, number> = { map: 7.5, show: 7, badge: 5 };
/** Point in each animation shown in the still image: everything has arrived. */
export const STILL_T = 99;
export const FILE_STEM: Record<WrappedKind, string> = { map: "offday-hanh-trinh", show: "offday-anh-hom-nay", badge: "offday-ngoi-sao" };

/** Map window under the three numbers, inside the card. */
const MAP_BOX = { x: 0, y: 96, w: CARD.w, h: CARD.h - 96 };

export type ExportAssets = {
  tour: OffdayTour;
  logo: HTMLImageElement | null;
  stars: HTMLImageElement | null;
  map: HTMLImageElement | null;
  /** The day's photos by enclosure. */
  images: Record<string, HTMLImageElement>;
  /** Nhi's line sticker of each enclosure, for the pins. */
  pins: Record<string, HTMLImageElement>;
};

export async function loadExportAssets(state: OffdayState, live?: LiveTrack): Promise<ExportAssets> {
  const [logo, stars, map] = await Promise.all([loadImg("/offday/nhi/logo.png"), loadImg("/offday/nhi/stars.svg"), loadImg(MAP_SRC), loadNhiFont()]);
  const images: Record<string, HTMLImageElement> = {};
  const pins: Record<string, HTMLImageElement> = {};
  await Promise.all(
    Object.entries(state.drawings).map(async ([id, drawing]) => {
      const pin = await loadImg(stickerSrc(id, "line"));
      if (pin) pins[id] = pin;
      if (!drawing?.dataUrl || (!drawing.photoDataUrl && isBlankDrawing(drawing.dataUrl))) return;
      const image = await loadImg(drawing.photoDataUrl ?? drawing.dataUrl);
      if (image) images[id] = image;
    })
  );
  return { tour: computeTour(state, live), logo, stars, map, images, pins };
}

/** Time on the recap: the real GPS time when the walk was recorded, else demo 7's estimate (walking at 1.1 m/s plus drawing time). */
export function tourSeconds(tour: OffdayTour): number {
  if (tour.seconds !== null && tour.seconds !== undefined) return tour.seconds;
  return tour.distanceMeters / 1.1 + tour.averageSeconds * tour.count;
}

export function hms(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function kmLabel(meters: number): string {
  return `${(meters / 1000).toFixed(1)}km`;
}

/** "45 phút", "1 tiếng rưỡi", "2 tiếng": the way people say it. */
export function spokenDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 53) return `${minutes} phút`;
  const halves = Math.max(2, Math.round(minutes / 30));
  return `${Math.floor(halves / 2)} tiếng${halves % 2 ? " rưỡi" : ""}`;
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
 * Part of the map shown in the recap window (demo-v7 rmView): the whole route padded by 120 px,
 * widened to the window's aspect and kept on the map, so the route always shows in full.
 */
function recapView(tour: OffdayTour, box: { w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const pts: Pt[] = tour.route.map((p) => ({ x: (p.x / 100) * MAP_W, y: (p.y / 100) * MAP_H }));
  const aspect = box.w / box.h;
  if (pts.length === 0) {
    const h = MAP_H;
    const w = h * aspect;
    return { x: (MAP_W - w) / 2, y: 0, w, h };
  }
  const pad = 120;
  let x0 = Math.min(...pts.map((p) => p.x)) - pad;
  let y0 = Math.min(...pts.map((p) => p.y)) - pad;
  let w = Math.max(...pts.map((p) => p.x)) + pad - x0;
  let h = Math.max(...pts.map((p) => p.y)) + pad - y0;
  if (w / h > aspect) {
    const nh = w / aspect;
    y0 -= (nh - h) / 2;
    h = nh;
  } else {
    const nw = h * aspect;
    x0 -= (nw - w) / 2;
    w = nw;
  }
  x0 = w >= MAP_W ? (MAP_W - w) / 2 : Math.max(0, Math.min(MAP_W - w, x0));
  y0 = h >= MAP_H ? (MAP_H - h) / 2 : Math.max(0, Math.min(MAP_H - h, y0));
  return { x: x0, y: y0, w, h };
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, baseline: number, size: number, maxWidth = 999) {
  ctx.font = `${size}px ${NHI_FONT}`;
  const width = ctx.measureText(value).width;
  if (width > maxWidth) ctx.font = `${(size * maxWidth) / width}px ${NHI_FONT}`;
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(value, x, baseline);
}

function drawContain(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.min(w / image.width, h / image.height);
  const dw = image.width * k;
  const dh = image.height * k;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** The map, the walked part of the route, a sticker at each enclosure as it is reached, and the blue dot. */
function paintRecapMap(ctx: CanvasRenderingContext2D, assets: ExportAssets, u: number, box: { x: number; y: number; w: number; h: number }) {
  const tour = assets.tour;
  const track = routeTrack(tour);
  const view = recapView(tour, box);
  const sc = box.w / view.w;
  const at = (p: Pt) => ({ x: box.x + (p.x - view.x) * sc, y: box.y + (p.y - view.y) * sc });
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  if (assets.map) ctx.drawImage(assets.map, box.x - view.x * sc, box.y - view.y * sc, MAP_W * sc, MAP_H * sc);
  const lim = u * track.len;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (track.pts.length > 1) {
    for (const [color, width] of [["#fff", 8], ["#000", 5], [YELLOW, 2.4]] as const) {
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
    const image = assets.pins[id];
    if (!animal || !image) return;
    const c = cellPosition(animal);
    const pen = at({ x: (c.x / 100) * MAP_W, y: (c.y / 100) * MAP_H });
    // A day with many stops gets smaller pins. None is cut off by the frame.
    const size = n > 6 ? 34 : 44;
    const edge = size * 0.64 + 12;
    const p = { x: Math.max(box.x + edge, Math.min(box.x + box.w - edge, pen.x)), y: Math.max(box.y + size * 1.1, pen.y) };
    const reached = u >= 1 || (i + 0.5) / n <= u;
    ctx.save();
    ctx.globalAlpha = reached ? 1 : 0.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y - size * 0.42, size * 0.64, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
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
    time: hms(tourSeconds(tour) * u),
    pens: `${reached}/${ANIMALS.length}`,
  };
}

/** Where the visitor's name sits in the badge card: [x, y, w, h]. */
export const NAME_BOX = [80, 34, 218, 28] as const;

export function badgeGreeting(name: string): string {
  return name ? `${name} ơi, bạn là` : "Bạn ơi, bạn là";
}

/** Columns that give the photos the most room for their number. */
function photoGrid(n: number): number {
  return n <= 1 ? 1 : n <= 4 ? 2 : 3;
}

/**
 * One frame of a recap card, with the origin at the card's top left. t = seconds since the start.
 * `hideName` leaves the greeting out while the visitor is typing.
 */
export function paintCard(ctx: CanvasRenderingContext2D, kind: WrappedKind, assets: ExportAssets, t: number, name: string, hideName = false) {
  const { w, h } = CARD;
  const outline = new Path2D(CARD.d);
  const pop = (delay: number, length = 0.5) => {
    const p = Math.min(1, Math.max(0, (t - delay) / length));
    return 1 - Math.pow(1 - p, 3);
  };
  ctx.save();
  ctx.clip(outline);
  ctx.fillStyle = "#fff";
  ctx.fillRect(-4, -4, w + 8, h + 8);
  if (kind === "map") {
    const u = easeInOut(Math.min(1, t / 6));
    paintRecapMap(ctx, assets, u, MAP_BOX);
    const s = recapStats(assets.tour, u);
    text(ctx, "Đã đi", 84.8, 59, 14);
    text(ctx, s.km, 84.8, 79.5, 18);
    text(ctx, "Thời gian", 199.8, 59, 14);
    text(ctx, s.time, 199.8, 79.5, 18);
    text(ctx, "Chuồng", 305.6, 59, 14);
    text(ctx, s.pens, 305.6, 79.5, 18);
  } else if (kind === "badge") {
    if (!hideName) text(ctx, badgeGreeting(name), 191.8, 55, 17, 300);
    text(ctx, "NGÔI SAO ĐANG LÊN", 191.8, 84.4, 24);
    text(ctx, "của Thảo Cầm Viên", 191.8, 111, 17);
    if (assets.stars) {
      const k = 0.3 + 0.7 * pop(0.1, 0.6);
      ctx.save();
      ctx.translate(198.2, 272.6);
      ctx.rotate(t >= STILL_T ? 0 : Math.sin(t * 2.4) * 0.05);
      ctx.scale(k, k);
      ctx.drawImage(assets.stars, -143.35, -124.85, 286.7, 249.7);
      ctx.restore();
    }
    const { tour } = assets;
    text(ctx, `Di chuyển ${kmLabel(tour.distanceMeters)} trong ${spokenDuration(tourSeconds(tour))}.`, 191.8, 457.7, 18, 330);
    text(ctx, "Giỏi quá đi!", 191.8, 479.3, 18);
  } else {
    const list = assets.tour.order.filter((id) => assets.images[id]);
    if (!list.length) text(ctx, "Chưa có ảnh nào hôm nay", w / 2, h / 2, 18);
    const cols = photoGrid(list.length);
    const rows = Math.ceil(list.length / cols);
    const area = { x: 26, y: 24, w: w - 52, h: h - 50 };
    const cw = area.w / cols;
    const ch = Math.min(area.h / rows, cw * 1.5);
    const y0 = area.y + (area.h - ch * rows) / 2;
    list.forEach((id, i) => {
      const row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? list.length - row * cols : cols;
      const image = assets.images[id]!;
      const k = pop(i * 0.14);
      const gap = cols === 1 ? 10 : 6;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(area.x + area.w / 2 + ((i % cols) - (inRow - 1) / 2) * cw, y0 + (row + 0.5) * ch);
      ctx.rotate(list.length === 1 ? 0 : (i % 2 ? 1 : -1) * 0.025);
      ctx.scale(0.5 + 0.5 * k, 0.5 + 0.5 * k);
      drawContain(ctx, image, -cw / 2 + gap / 2, -ch / 2 + gap / 2, cw - gap, ch - gap);
      ctx.restore();
    });
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.stroke(outline);
}

/** A blank download page. Draw in artboard units with `paintPage`. */
export function makePage(width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((width * 16) / 9);
  return { canvas, ctx: canvas.getContext("2d"), scale: width / PAGE_W };
}

export function paintPage(ctx: CanvasRenderingContext2D, scale: number, kind: WrappedKind, assets: ExportAssets, t: number, name: string) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  if (assets.logo) drawContain(ctx, assets.logo, 154, 66, 132, 60);
  ctx.translate((PAGE_W - CARD.w) / 2, 168);
  paintCard(ctx, kind, assets, t, name);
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
