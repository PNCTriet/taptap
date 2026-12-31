/**
 * Paints the wrap: one continuous strip, cut every 1080 px into slides, each a 6 s loop.
 * What crosses a join (animals, road edges, yellow ground) never moves, so two
 * neighbouring clips always meet even when Instagram starts them at different times.
 */
import { wrapLine } from "@/data/offday/wrap-copy";
import { LOOP_S, SLIDE_H, SLIDE_W, countUp } from "@/features/offday/carousel/plan";
import type { WrapScene, WrapStop } from "@/features/offday/carousel/scene";
import { WRAP_YELLOW, boil, clock, dayMonth, drawCover, handText, makeCanvas, wobblyBox, type Picture } from "@/lib/offday/canvas-kit";
import { liveFrame } from "@/lib/offday/live-photo";
import { standAnimal } from "@/lib/offday/templates";

type Ctx = CanvasRenderingContext2D;
type Locale = "en" | "vi";

const DAYS = {
  vi: ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

/** Road height along the strip. It climbs on the last slide to leave room for the numbers. */
function roadY(x: number, slides: number): number {
  const wave = 1222 + 42 * Math.sin(x / 300 + 0.6) + 22 * Math.sin(x / 137);
  const u = Math.max(0, Math.min(1, (x - (slides - 2) * SLIDE_W - 500) / 700));
  return wave - 150 * u * u * (3 - 2 * u);
}

/** Length of the road from its start to x, so every slide picks up the dashes where the last one left them. */
function roadLength(x: number, slides: number): number {
  let sum = 0;
  for (let a = -24; a < x; a += 12) sum += Math.hypot(12, roadY(a + 12, slides) - roadY(a, slides));
  return sum;
}

function tracePath(ctx: Ctx, slides: number, from: number, to: number) {
  ctx.beginPath();
  for (let x = from; x <= to; x += 12) ctx.lineTo(x, roadY(x, slides));
}

function yellowGround(ctx: Ctx, slides: number) {
  const fillAndLine = () => {
    ctx.fillStyle = WRAP_YELLOW;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#000";
    ctx.stroke();
  };
  ctx.beginPath();
  ctx.moveTo(-10, 560);
  ctx.bezierCurveTo(40, 440, 170, 430, 340, 432);
  ctx.bezierCurveTo(500, 434, 640, 436, 690, 520);
  ctx.bezierCurveTo(744, 620, 700, 1010, 735, 1360);
  ctx.lineTo(-10, 1360);
  ctx.closePath();
  fillAndLine();
  const edge = (x: number, down: boolean) => {
    const pts: [number, number][] = [[0, -10], [14, 260], [-14, 520], [12, 790], [-10, 1060], [8, 1360]];
    const run = down ? pts : [...pts].reverse();
    ctx.lineTo(x + run[0]![0], run[0]![1]);
    for (let i = 1; i < run.length; i++) {
      const [ax, ay] = run[i - 1]!;
      const [bx, by] = run[i]!;
      ctx.bezierCurveTo(x + ax, (ay + by) / 2, x + bx, (ay + by) / 2, x + bx, by);
    }
  };
  for (let i = 2; i < slides; i += 2) {
    const right = i === slides - 1 ? slides * SLIDE_W + 40 : (i + 1) * SLIDE_W + 110;
    ctx.beginPath();
    edge(i * SLIDE_W - 200, true);
    edge(right, false);
    ctx.closePath();
    fillAndLine();
  }
}

function road(ctx: Ctx, slides: number) {
  const end = slides * SLIDE_W + 40;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [color, width] of [["#000", 36], ["#fff", 24]] as const) {
    tracePath(ctx, slides, -40, end);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** Where each seam animal stands. The one before the last slide stands higher, above the numbers. */
function seamAnimals(ctx: Ctx, scene: WrapScene) {
  scene.seamArt.forEach((art, i) => {
    if (!art) return;
    const last = i === scene.seamArt.length - 1;
    const neck = art.id === "huou" && art.photo;
    standAnimal(ctx, art, (i + 1) * SLIDE_W, last ? 1160 : neck ? 1362 : 1330, art.size.w * (last && neck ? 0.72 : 1));
  });
}

function photoCard(ctx: Ctx, stop: WrapStop, cx: number, cy: number, w: number, h: number, deg: number, t: number, seed: number, label?: string) {
  const pic = liveFrame(stop.live, t);
  const pad = Math.max(12, w * 0.032);
  const foot = label ? Math.max(44, w * 0.15) : pad;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(((deg + boil(t, seed)) * Math.PI) / 180);
  wobblyBox(ctx, -w / 2, -h / 2, w, h, Math.min(46, w * 0.09));
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#000";
  ctx.stroke();
  ctx.save();
  wobblyBox(ctx, -w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad - foot, Math.min(30, w * 0.06));
  ctx.clip();
  if (pic) drawCover(ctx, pic, -w / 2 + pad - 4, -h / 2 + pad - 4, w - pad * 2 + 8, h - pad - foot + 8, 0.3);
  ctx.restore();
  if (label) handText(ctx, label, 0, h / 2 - foot * 0.32, foot * 0.62, { align: "center", max: w - pad * 2 });
  ctx.restore();
}

function lines(ctx: Ctx, value: string, x: number, y: number, size: number, max: number, align: CanvasTextAlign = "center") {
  value.split("\n").forEach((line, i) => handText(ctx, line, x, y + i * size * 1.18, size, { align, max }));
}

/** [x, y, degrees]: short strokes around the arch behind the visitor. */
const RAYS = [[70, 402, -112], [182, 392, -102], [296, 388, -94], [410, 390, -88], [524, 394, -80], [636, 416, -58], [716, 500, -28]] as const;

/** Rays that flick between two hand-drawn poses. */
function rays(ctx: Ctx, t: number) {
  const pose = Math.floor(t * 2 + 1e-6) % 2;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 7;
  ctx.strokeStyle = "#000";
  RAYS.forEach(([x, y, deg], i) => {
    const a = (deg * Math.PI) / 180;
    const long = (i + pose) % 2 === 0 ? 52 : 28;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
    ctx.stroke();
  });
  ctx.restore();
}

function stars(ctx: Ctx, pic: Picture | null, cx: number, cy: number, w: number, t: number, seed: number) {
  if (!pic) return;
  const pulse = 1 + 0.08 * Math.sin((t * Math.PI * 2) / 1.5 + seed);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((boil(t, seed) * 6 * Math.PI) / 180);
  ctx.scale(pulse, pulse);
  ctx.drawImage(pic.el, -w / 2, (-w * 0.87) / 2, w, w * 0.87);
  ctx.restore();
}

/** Letters hop one after another. */
function hoppingText(ctx: Ctx, value: string, cx: number, y: number, size: number, max: number, t: number, from: number) {
  handText(ctx, "", 0, 0, size);
  const wide = ctx.measureText(value).width;
  const px = wide > max ? (size * max) / wide : size;
  handText(ctx, "", 0, 0, px);
  let x = cx - ctx.measureText(value).width / 2;
  [...value.normalize("NFC")].forEach((letter, i) => {
    const hop = Math.max(0, Math.sin((t / 3) * Math.PI * 2 - (from + i) * 0.32));
    const w = ctx.measureText(letter).width;
    ctx.fillText(letter, x, y - 26 * hop * hop);
    x += w;
  });
}

function coverSlide(ctx: Ctx, scene: WrapScene, t: number, locale: Locale) {
  if (scene.logo) ctx.drawImage(scene.logo.el, 70, 76, 560, (560 * scene.logo.h) / scene.logo.w);
  handText(ctx, `${DAYS[locale][scene.day.getDay()]} ${dayMonth(scene.day)}`, 664, 146, 46, { max: 370 });
  handText(ctx, locale === "vi" ? "ở Thảo Cầm Viên" : "at Saigon Zoo", 664, 202, 46, { max: 370 });
  rays(ctx, t);
  const first = scene.stops[scene.coverId ?? ""];
  if (scene.person) {
    const { person } = scene;
    const k = Math.min(640 / person.w, 830 / person.h);
    ctx.save();
    ctx.translate(366, SLIDE_H + 14);
    ctx.rotate((boil(t) * 0.9 * Math.PI) / 180);
    ctx.drawImage(person.el, (-person.w * k) / 2, -person.h * k, person.w * k, person.h * k);
    ctx.restore();
  } else if (first) {
    // Whole photos in a loose stack: the chosen one in front, the next two stops peeking out.
    const ids = scene.plan.mids.flat();
    const at = ids.indexOf(first.id);
    const behind = [1, 2].map((n) => ids[(at + n) % ids.length]!).filter((id, i, all) => id !== first.id && all.indexOf(id) === i);
    if (behind[1]) photoCard(ctx, scene.stops[behind[1]]!, 250, 806, 470, 610, -13, t, 2);
    if (behind[0]) photoCard(ctx, scene.stops[behind[0]]!, 478, 812, 470, 610, 10, t, 1);
    photoCard(ctx, first, 360, 868, 520, 680, -2, t, 0);
  }
  stars(ctx, scene.stars, 800, 420, 150, t, 1);
}

function photoSlide(ctx: Ctx, scene: WrapScene, index: number, t: number, locale: Locale) {
  const stops = scene.plan.mids[index]!.map((id) => scene.stops[id]!);
  const lean = index % 2 ? 1 : -1;
  if (stops.length === 1) {
    const stop = stops[0]!;
    photoCard(ctx, stop, 540, 400, 590, 690, 2.5 * lean, t, index);
    handText(ctx, clock(stop.at), 540, 872, 104, { align: "center" });
    lines(ctx, wrapLine(stop.id)[locale], 540, 932, 42, 370);
    stars(ctx, scene.stars, lean > 0 ? 180 : 890, 130, 120, t, index);
    return;
  }
  const label = (stop: WrapStop) => `${clock(stop.at)} ${stop.name[locale]}`;
  if (stops.length === 2) {
    photoCard(ctx, stops[0]!, 300, 350, 470, 580, -3, t, 0, label(stops[0]!));
    photoCard(ctx, stops[1]!, 780, 450, 470, 580, 3, t, 1, label(stops[1]!));
    lines(ctx, wrapLine(stops[lean > 0 ? 0 : 1]!.id)[locale], 540, 880, 44, 420);
    return;
  }
  const across = stops.length > 4 ? 3 : 2;
  const [w, h] = across === 3 ? [318, 410] : [430, 440];
  stops.forEach((stop, i) => {
    const row = Math.floor(i / across);
    const inRow = Math.min(across, stops.length - row * across);
    const cx = 540 + ((i % across) - (inRow - 1) / 2) * (w + 24);
    photoCard(ctx, stop, cx, 270 + row * (h + 12), w, h, i % 2 ? 2 : -2, t, i, label(stop));
  });
}

function finishSlide(ctx: Ctx, scene: WrapScene, t: number, locale: Locale) {
  const vi = locale === "vi";
  handText(ctx, vi ? "Hôm nay bạn là" : "Today you are", 540, 110, 46, { align: "center" });
  const title = vi ? ["NGÔI SAO", "ĐANG LÊN"] : ["A RISING", "STAR"];
  hoppingText(ctx, title[0]!, 540, 262, 132, 900, t, 0);
  hoppingText(ctx, title[1]!, 540, 402, 132, 900, t, title[0]!.length);
  handText(ctx, vi ? "của Thảo Cầm Viên" : "of Saigon Zoo", 540, 476, 46, { align: "center" });
  const ids = scene.plan.mids.flat();
  const last = scene.stops[ids[ids.length - 1] ?? ""];
  if (last) photoCard(ctx, last, 730, 780, 500, 500, 3, t, 1, vi ? "về đích rồi nè" : "made it");
  stars(ctx, scene.stars, 330, 610, 230, t, 0);
  stars(ctx, scene.stars, 1000, 520, 110, t, 2);
}

/** Drawn over everything on the last slide: they must stay readable. */
function numbers(ctx: Ctx, scene: WrapScene, t: number, locale: Locale) {
  const s = scene.stats(countUp(t));
  const vi = locale === "vi";
  const cells = [
    [vi ? "Đã đi" : "Walked", s.km],
    [vi ? "Thời gian" : "Time", s.time],
    [vi ? "Chuồng" : "Stops", s.pens],
  ];
  cells.forEach(([label, value], i) => {
    const x = 200 + i * 340;
    handText(ctx, label!, x, 1222, 38, { align: "center" });
    handText(ctx, value!, x, 1296, 72, { align: "center" });
  });
}

/** Still parts are painted once per slide and size, then reused for every frame. */
export type SlideLayers = { back: HTMLCanvasElement; front: HTMLCanvasElement; dash: number };

export function slideLayers(scene: WrapScene, slide: number, scale: number): SlideLayers {
  const make = (paint: (ctx: Ctx) => void) => {
    const made = makeCanvas(SLIDE_W * scale, SLIDE_H * scale)!;
    made.ctx.setTransform(scale, 0, 0, scale, -slide * SLIDE_W * scale, 0);
    paint(made.ctx);
    return made.canvas;
  };
  return {
    back: make((ctx) => {
      yellowGround(ctx, scene.plan.slides);
      road(ctx, scene.plan.slides);
    }),
    front: make((ctx) => seamAnimals(ctx, scene)),
    dash: roadLength(slide * SLIDE_W - 24, scene.plan.slides),
  };
}

export function paintSlide(ctx: Ctx, scene: WrapScene, layers: SlideLayers, slide: number, seconds: number, scale: number, locale: Locale) {
  const t = seconds % LOOP_S;
  const { slides } = scene.plan;
  const from = slide * SLIDE_W;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(layers.back, 0, 0);

  // Along the road: dashes run left, the walker crosses the slide once per loop.
  ctx.setTransform(scale, 0, 0, scale, -from * scale, 0);
  ctx.save();
  ctx.setLineDash([26, 24]);
  ctx.lineDashOffset = layers.dash + (t / LOOP_S) * 600;
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#000";
  tracePath(ctx, slides, from - 24, from + SLIDE_W + 36);
  ctx.stroke();
  ctx.restore();
  if (scene.walker) {
    const x = from - 90 + (t / LOOP_S) * (SLIDE_W + 180);
    const step = Math.abs(Math.sin((t / 0.5) * Math.PI));
    ctx.save();
    ctx.translate(x, roadY(x, slides) - 8 - step * 22);
    ctx.rotate(Math.sin((t / 0.5) * Math.PI) * 0.07);
    ctx.drawImage(scene.walker.el, -75, -140, 150, 150);
    ctx.restore();
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (slide === 0) coverSlide(ctx, scene, t, locale);
  else if (slide === slides - 1) finishSlide(ctx, scene, t, locale);
  else photoSlide(ctx, scene, slide - 1, t, locale);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(layers.front, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (slide === slides - 1) numbers(ctx, scene, t, locale);
}
