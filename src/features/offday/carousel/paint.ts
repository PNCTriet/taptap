/**
 * Paints the wrap as a contact sheet: film rows run across the whole strip, cut every
 * 1080 px into slides, with the best shots printed large and taped on top.
 * The film never moves, so two neighbouring clips always meet even when Instagram
 * starts them at different times. What moves stays inside its own slide.
 */
import { wrapLine } from "@/data/offday/wrap-copy";
import { FRAME_STEP, LOOP_S, PICK_X, ROWS, SLIDE_H, SLIDE_W, countUp, framesOn } from "@/features/offday/carousel/plan";
import type { RollPicture, WrapScene, WrapStop } from "@/features/offday/carousel/scene";
import { WRAP_YELLOW, boil, clock, dayMonth, drawCover, handText, makeCanvas, type Picture } from "@/lib/offday/canvas-kit";
import { liveFrame } from "@/lib/offday/live-photo";

type Ctx = CanvasRenderingContext2D;
type Locale = "en" | "vi";

const RED = "#ff3a1d";
const AMBER = "#ffb02e";
const MONO = '700 17px ui-monospace, Menlo, "Roboto Mono", monospace';
const FRAME_W = 378;
const FRAME_H = 252;
const FRAME_TOP = 39;
const ROW_STEP = 338;
const rowY = (row: number) => 2 + row * ROW_STEP;

/** A photo with more contrast, less colour and a warm cast. Blended, because Safari has no canvas filters. */
function filmPhoto(ctx: Ctx, pic: Picture, x: number, y: number, w: number, h: number) {
  drawCover(ctx, pic, x, y, w, h, 0.3);
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = 0.5;
  drawCover(ctx, pic, x, y, w, h, 0.3);
  for (const [mode, color, alpha] of [["saturation", "#808080", 0.2], ["multiply", "#ffe9c4", 0.4]] as const) {
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function filmFrame(ctx: Ctx, shown: RollPicture | undefined, pic: Picture | null, x: number, y: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, FRAME_W, FRAME_H);
  ctx.clip();
  if (pic && shown?.drawn) {
    ctx.fillStyle = "#eadcc0";
    ctx.fillRect(x, y, FRAME_W, FRAME_H);
    const k = Math.min((FRAME_W - 60) / pic.w, (FRAME_H - 30) / pic.h);
    ctx.drawImage(pic.el, x + (FRAME_W - pic.w * k) / 2, y + (FRAME_H - pic.h * k) / 2, pic.w * k, pic.h * k);
  } else if (pic) filmPhoto(ctx, pic, x, y, FRAME_W, FRAME_H);
  ctx.restore();
}

/** The photo on the last slide: the latest one that is not already on the cover. */
function pickedStop(scene: WrapScene): WrapStop | undefined {
  const ids = scene.plan.mids.flat().reverse();
  return scene.stops[ids.find((id) => id !== scene.coverId) ?? ids[0] ?? ""];
}

/** The film rows on one slide, in strip coordinates. */
function film(ctx: Ctx, scene: WrapScene, slide: number) {
  const { slides } = scene.plan;
  const left = slide * SLIDE_W;
  ctx.fillStyle = "#000";
  ctx.fillRect(left, 0, SLIDE_W, SLIDE_H);
  for (let row = 0; row < ROWS; row++) {
    const y = rowY(row);
    ctx.fillStyle = "#15130f";
    ctx.fillRect(left, y, SLIDE_W, 330);
    ctx.fillStyle = "#f2efe6";
    // 36 px between holes: exactly 30 per slide, so they carry on across a join.
    for (let x = left - 32 + (row % 2) * 18; x < left + SLIDE_W; x += 36) {
      for (const hole of [y + 6, y + 311]) {
        ctx.beginPath();
        ctx.roundRect(x, hole, 20, 13, 4);
        ctx.fill();
      }
    }
  }
  const pick = (slides - 1) * SLIDE_W + PICK_X;
  ctx.font = MONO;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (const frame of framesOn(slide, slides, scene.roll.length)) {
    const y = rowY(frame.row);
    const shown = scene.roll[frame.pick];
    const picked = frame.row === 0 && frame.x === pick;
    filmFrame(ctx, picked ? undefined : shown, (picked ? pickedStop(scene)?.live.photos[0] : shown?.pic) ?? null, frame.x, y + FRAME_TOP);
    ctx.fillStyle = AMBER;
    ctx.fillText(`${frame.no}  ▸ ${frame.no}A`, frame.x + 90, y + 307);
    if (frame.no % 2) ctx.fillText("OFF ĐÂY 400", frame.x + 60, y + 34);
  }
}

/** Frames that sit whole inside the slide play their burst, each a little out of step. */
function playingFrames(ctx: Ctx, scene: WrapScene, slide: number, t: number) {
  const left = slide * SLIDE_W;
  const pick = (scene.plan.slides - 1) * SLIDE_W + PICK_X;
  for (const frame of framesOn(slide, scene.plan.slides, scene.roll.length)) {
    if (frame.x < left || frame.x + FRAME_W > left + SLIDE_W) continue;
    const picked = frame.row === 0 && frame.x === pick;
    const live = picked ? pickedStop(scene)?.live : scene.roll[frame.pick]?.live;
    if (!live || live.burst.length < 2) continue;
    filmFrame(ctx, undefined, liveFrame(live, t + (picked ? 0 : frame.row * 0.7)), frame.x - left, rowY(frame.row) + FRAME_TOP);
  }
}

/** A white-bordered print lying on the film. */
function print(ctx: Ctx, stop: WrapStop, x: number, y: number, w: number, h: number, deg: number, t: number, seed: number) {
  const pic = liveFrame(stop.live, t);
  const pad = Math.round(8 + w * 0.02);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(((deg + boil(t, seed) * 0.6) * Math.PI) / 180);
  // Stacked see-through boxes: a real canvas shadow is too slow to redraw 30 times a second.
  ctx.fillStyle = "rgba(0,0,0,.11)";
  for (let grow = 26; grow >= 2; grow -= 6) ctx.fillRect(-w / 2 - grow, -h / 2 - grow + 14, w + grow * 2, h + grow * 2);
  ctx.fillStyle = "#fbfaf4";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  if (pic) filmPhoto(ctx, pic, -w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2);
  ctx.restore();
}

/** Torn yellow tape as wide as what is written on it. `x` is its left edge, or its right edge with `right`. */
function tape(ctx: Ctx, value: string, x: number, y: number, size: number, deg: number, opts: { max?: number; right?: boolean; logo?: Picture | null } = {}) {
  const rows = value.split("\n");
  handText(ctx, "", 0, 0, size);
  let px = size;
  let wide = Math.max(...rows.map((row) => ctx.measureText(row).width));
  const max = (opts.max ?? 960) - 60;
  if (wide > max) {
    px = (size * max) / wide;
    wide = max;
  }
  const logoW = opts.logo ? 230 : 0;
  const logoH = opts.logo ? (logoW * opts.logo.h) / opts.logo.w : 0;
  const w = Math.max(wide, logoW) + 60;
  const line = px * 1.12;
  const h = rows.length * line + 32 + (logoH ? logoH + 6 : 0);
  ctx.save();
  ctx.translate(opts.right ? x - w / 2 : x + w / 2, y + h / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.fillStyle = WRAP_YELLOW;
  ctx.beginPath();
  const teeth = 8;
  for (let i = 0; i <= teeth; i++) ctx.lineTo(w / 2 - (i % 2) * 8, -h / 2 + (h * i) / teeth);
  for (let i = teeth; i >= 0; i--) ctx.lineTo(-w / 2 + (i % 2) * 8, -h / 2 + (h * i) / teeth);
  ctx.closePath();
  ctx.fill();
  let top = -h / 2 + 16;
  if (opts.logo) {
    ctx.drawImage(opts.logo.el, -logoW / 2, top, logoW, logoH);
    top += logoH + 6;
  }
  rows.forEach((row, i) => {
    handText(ctx, row, opts.logo ? 0 : -w / 2 + 30, top + line * i + px * 0.86, px, { align: opts.logo ? "center" : "left" });
  });
  ctx.restore();
}

/** Red pencil: whole at the start and end of the loop, drawn again in between. */
function pencil(ctx: Ctx, path: string, length: number, width: number, t: number, from: number, x = 0, y = 0) {
  const u = t < 0.6 ? 1 : Math.max(0, Math.min(1, (t - 0.6 - from) / 0.7));
  if (u <= 0) return;
  ctx.save();
  ctx.translate(x + boil(t, 1) * 2, y + boil(t, 2) * 2);
  ctx.strokeStyle = RED;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (u < 1) ctx.setLineDash([length * u, length * 2]);
  ctx.stroke(new Path2D(path));
  ctx.restore();
}

const CIRCLE = "M210 1010 C40 760 60 210 420 96 C760 0 1060 260 1024 690 C1000 1010 760 1150 470 1130 C300 1118 200 1040 150 900";
const PICK = "M580 60 C490 120 520 300 720 322 C920 340 1000 240 970 140 C940 30 740 4 610 34";
const ARROW = "M530 210 C420 250 340 330 310 470";
const HEAD = "M270 400 L308 476 L376 420";

function coverSlide(ctx: Ctx, scene: WrapScene, t: number, locale: Locale) {
  const vi = locale === "vi";
  const stop = scene.stops[scene.coverId ?? ""];
  if (stop) {
    print(ctx, stop, 150, 110, 800, 1000, -3.5, t, 0);
    pencil(ctx, CIRCLE, 3300, 13, t, 0.2);
  }
  tape(ctx, vi ? "Rửa phim\nThảo Cầm Viên" : "Fresh prints,\nSaigon Zoo", 40, 1092, 76, -3, { max: 640 });
  tape(ctx, `${dayMonth(scene.day)}.${String(scene.day.getFullYear()).slice(2)}`, 1040, 1076, 52, 4, { right: true, logo: scene.logo });
}

function photoSlide(ctx: Ctx, scene: WrapScene, index: number, t: number, locale: Locale) {
  const stops = scene.plan.mids[index]!.map((id) => scene.stops[id]!);
  const label = (stop: WrapStop) => `${clock(stop.at)}, ${stop.name[locale].toLocaleLowerCase(locale)}`;
  const joke = (stop: WrapStop) => wrapLine(stop.id)[locale];
  // Every other slide leans the other way.
  const lean = index % 2 ? 1 : -1;
  if (stops.length === 1) {
    const [stop] = stops;
    print(ctx, stop!, lean > 0 ? 210 : 80, 70, 790, 1000, 2.5 * lean, t, index);
    tape(ctx, label(stop!), lean > 0 ? 40 : 1040, 60, 62, -3 * lean, { right: lean < 0 });
    tape(ctx, joke(stop!), lean > 0 ? 1040 : 40, 1090, 72, 2.5 * lean, { right: lean > 0, max: 800 });
    return;
  }
  if (stops.length === 2) {
    print(ctx, stops[0]!, 50, 70, 600, 750, -5, t, 0);
    print(ctx, stops[1]!, 390, 440, 650, 812, 4, t, 1);
    tape(ctx, label(stops[0]!), 1050, 240, 56, 3, { right: true, max: 640 });
    tape(ctx, joke(stops[0]!), 30, 860, 48, -4, { max: 440 });
    tape(ctx, label(stops[1]!), 36, 1212, 56, -2, { max: 760 });
    return;
  }
  const across = stops.length > 4 ? 3 : 2;
  const [w, h] = across === 3 ? [330, 520] : [500, 570];
  stops.forEach((stop, i) => {
    const row = Math.floor(i / across);
    const inRow = Math.min(across, stops.length - row * across);
    const x = SLIDE_W / 2 + ((i % across) - inRow / 2) * (w + 16) + 8;
    const y = (across === 3 ? 60 : 40) + row * (h + (across === 3 ? 100 : 70));
    print(ctx, stop, x, y, w, h, i % 2 ? 2 : -2, t, i);
    tape(ctx, label(stop), x + 10, y + h - 44, across === 3 ? 38 : 46, i % 2 ? -2 : 2, { max: w - 10 });
  });
}

function finishSlide(ctx: Ctx, scene: WrapScene, t: number, locale: Locale) {
  const vi = locale === "vi";
  const stop = pickedStop(scene);
  if (stop) print(ctx, stop, 350, 410, 670, 838, 3, t, 1);
  // Two passes of the pencil over the frame before the good one.
  const no = PICK_X - FRAME_STEP;
  pencil(ctx, "M50 10 L330 250", 380, 14, t, 0.1, no, rowY(0) + FRAME_TOP);
  pencil(ctx, "M330 6 L54 256", 380, 14, t, 0.6, no, rowY(0) + FRAME_TOP);
  pencil(ctx, PICK, 1500, 15, t, 1.2);
  pencil(ctx, ARROW, 380, 14, t, 1.9);
  pencil(ctx, HEAD, 220, 14, t, 2.3);
  tape(ctx, vi ? "Lấy tấm này!" : "Print this one!", 36, 520, 68, -5);
  const s = scene.stats(countUp(t));
  tape(ctx, `${vi ? "đi" : "walked"} ${s.km}`, 44, 716, 54, 3);
  tape(ctx, `${vi ? "trong" : "in"} ${s.time}`, 40, 836, 54, -3);
  tape(ctx, `${s.pens} ${vi ? "chuồng" : "stops"}`, 48, 956, 54, 2);
  tape(ctx, vi ? "ở Thảo Cầm Viên" : "at Saigon Zoo", 36, 1120, 44, -3, { logo: scene.logo });
}

/** The still film, painted once per slide and size, then reused for every frame. */
export type SlideLayers = { film: HTMLCanvasElement };

export function slideLayers(scene: WrapScene, slide: number, scale: number): SlideLayers {
  const made = makeCanvas(SLIDE_W * scale, SLIDE_H * scale)!;
  made.ctx.setTransform(scale, 0, 0, scale, -slide * SLIDE_W * scale, 0);
  film(made.ctx, scene, slide);
  return { film: made.canvas };
}

export function paintSlide(ctx: Ctx, scene: WrapScene, layers: SlideLayers, slide: number, seconds: number, scale: number, locale: Locale) {
  const t = seconds % LOOP_S;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(layers.film, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  playingFrames(ctx, scene, slide, t);
  if (slide === 0) coverSlide(ctx, scene, t, locale);
  else if (slide === scene.plan.slides - 1) finishSlide(ctx, scene, t, locale);
  else photoSlide(ctx, scene, slide - 1, t, locale);
}
