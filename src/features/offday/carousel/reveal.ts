/**
 * The moment at the last stop. It picks up where the opening ended, in the tunnel of print frames; every print of the
 * day circles in it, faster and faster, is pulled in, and bursts into pieces that build an animal. One flash turns the page white and says who
 * the visitor is. A 9:16 clip that is watched once.
 */
import { WRAP_RESULT_INTRO } from "@/data/offday/wrap-lines";
import { cellsOf, mosaicOf, mosaicPhotos } from "@/features/offday/carousel/mosaic";
import type { WrapScene } from "@/features/offday/carousel/scene";
import { resultOf } from "@/lib/offday/wrap-words";
import { drawCover, makeCanvas, tinted, type Picture } from "@/lib/offday/canvas-kit";
import { PEN, PrintShop, burst, fitWriting, jitter, underline, write, type Fitted, type Writing } from "@/lib/offday/instax";

type Ctx = CanvasRenderingContext2D;
export const REVEAL_W = 1080;
export const REVEAL_H = 1920;
export const REVEAL_S = 9.6;
/** The second everything is on screen: the still, and when the buttons come in. */
export const REVEAL_DONE = 7;

/** Prints are pulled in, then burst. */
const PULL = 2.5;
const BURST = 2.95;
const FLASH = 4.8;
const MID = { x: REVEAL_W / 2, y: 960 };
const ANIMAL = { x: 150, y: 330, size: 780 };
/** Where the black half begins after the flash. */
const EDGE = 1140;

const clamp = (u: number) => Math.max(0, Math.min(1, u));
const during = (t: number, from: number, long: number) => clamp((t - from) / long);
const out = (u: number) => 1 - (1 - u) ** 3;
const inOut = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** Steady scatter: the same print always flies the same way. */
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export function makeReveal(scene: WrapScene, locale: "en" | "vi", scale: number): ((ctx: Ctx, t: number) => void) | null {
  const animal = scene.words.ketqua?.animal;
  const shadow = animal ? scene.shadows[animal] : undefined;
  const whole = animal ? mosaicOf(scene, animal) : null;
  if (!animal || !shadow || !whole) return null;
  const photos = mosaicPhotos(scene);
  const cells = cellsOf(shadow, photos.length);
  const shop = new PrintShop(scale);
  const logo = scene.logo ? tinted(scene.logo, "#fff") : null;
  const small = photos.map((pic) => square(pic, ANIMAL.size * cells[0]!.size * scale));
  const [name = "", reason = ""] = scene.words.ketqua?.text ?? [];
  const vi = locale === "vi";
  const rivals = scene.finalists.length ? scene.finalists : [animal];
  const fitted = new Map<string, Fitted>();
  const say = (ctx: Ctx, text: string, y: number, writing: Omit<Writing, "align">, t: number, from: number, long: number, line = false) => {
    const u = during(t, from, long);
    if (!u) return;
    const full: Writing = { ...writing, align: "center" };
    if (!fitted.has(text)) fitted.set(text, fitWriting(ctx, text, full));
    const fit = fitted.get(text)!;
    const move = jitter(t);
    ctx.save();
    ctx.translate(REVEAL_W / 2 + move.x, y + move.y);
    ctx.rotate(((-2.5 + move.deg) * Math.PI) / 180);
    write(ctx, fit, full, [0, u]);
    const under = during(t, from + long, 0.35);
    if (line && under) underline(ctx, -fit.widths[0]! / 2, fit.size * 1.12 + 6, fit.widths[0]!, t, [0, under], writing.color);
    ctx.restore();
  };

  /** Print frames inside print frames, the last picture of the opening. `depth` counts the frames flown through so far. */
  const tunnel = (ctx: Ctx, depth: number, alpha: number) => {
    ctx.save();
    ctx.translate(MID.x, MID.y);
    ctx.strokeStyle = "#fff";
    for (let k = Math.ceil(-12 - depth); k + depth < 13; k++) {
      const at = k + depth;
      const grow = 1.163 ** at;
      ctx.save();
      ctx.rotate(((40 - 7.5 * at) * Math.PI) / 180);
      ctx.globalAlpha = alpha * clamp((at + 12) / 5);
      ctx.lineWidth = 10.8 * grow;
      ctx.strokeRect(-331 * grow, -422 * grow, 662 * grow, 844 * grow);
      ctx.restore();
    }
    ctx.restore();
  };
  /** Never more than three frames a second past any point, so the tunnel does not flicker. */
  const depthAt = (t: number) => 0.6 * t + 0.24 * t ** 2.2;

  /** Where print i is on its way around the middle. `z` is 1 in front, -1 behind. */
  const orbit = (i: number, t: number) => {
    const come = out(during(t, 0.3 + i * 0.09, 0.7));
    const pull = during(t, PULL + (i % 4) * 0.03, 0.34) ** 2;
    const turn = (i / photos.length) * Math.PI * 2 * 5 + 1.2 * t + 0.62 * t ** 2.7;
    const z = Math.sin(turn);
    const reach = mix(1500, 400, come) * (1 - pull);
    const level = ((i + 0.5) / photos.length - 0.5) * 1180;
    return { x: MID.x + Math.cos(turn) * reach, y: MID.y + mix(level + z * 60, 0, pull), z, size: (0.72 + 0.34 * z) * (1 - 0.75 * pull), deg: Math.cos(turn) * 14 + (chance(i) - 0.5) * 16, shown: come > 0 && pull < 1 };
  };

  const before = (ctx: Ctx, t: number) => {
    ctx.fillStyle = "#0d0d0d";
    ctx.fillRect(0, 0, REVEAL_W, REVEAL_H);
    if (t < BURST) {
      const ring = photos.map((pic, i) => ({ pic, i, now: orbit(i, t) })).filter(({ now }) => now.shown).sort((a, b) => a.now.z - b.now.z);
      const draw = (front: boolean) => {
        for (const { pic, i, now } of ring)
          if (now.z >= 0 === front)
            // Two fainter copies behind each print once it is fast.
            for (const lag of t > 1.3 ? [0.05, 0.025, 0] : [0]) {
              const at = lag ? orbit(i, t - lag) : now;
              shop.print(ctx, { pic }, { kind: "square", w: 300, cx: at.x, cy: at.y, deg: at.deg }, { scale: at.size, alpha: lag ? 0.22 : 1 });
            }
      };
      tunnel(ctx, depthAt(t), 1);
      draw(false);
      draw(true);
      const strip = out(during(t, 0.4, 0.3));
      if (t < PULL && strip) {
        // On a strip of paper, like the lines of the opening that sit over the tunnel.
        const move = jitter(t);
        ctx.save();
        ctx.translate(REVEAL_W / 2 + move.x, 200 + move.y);
        ctx.rotate(((-2.5 + move.deg) * Math.PI) / 180);
        ctx.fillStyle = "#fff";
        ctx.fillRect(-430, -86, 860 * strip, 172);
        ctx.restore();
        say(ctx, vi ? `${photos.length} điểm, ${photos.length} tấm` : `${photos.length} stops, ${photos.length} photos`, 134, { size: 104, max: 780, rows: 1, color: "#111" }, t, 0.55, 0.55);
      }
      return;
    }

    const s = t - BURST;
    if (s < 0.3) tunnel(ctx, depthAt(t), 1 - s / 0.3);
    const shake = during(t, 4, FLASH - 4) ** 2 * 26 + (1 - during(t, BURST, 0.3)) * 22;
    const zoom = 1 + 0.16 * during(t, 3.7, FLASH - 3.7) ** 2;
    ctx.save();
    ctx.translate(MID.x + (chance(Math.floor(t * 30)) - 0.5) * shake, MID.y + (chance(Math.floor(t * 30) + 9) - 0.5) * shake);
    ctx.scale(zoom, zoom);
    ctx.translate(-MID.x, -MID.y);
    if (s < 0.55) {
      ctx.strokeStyle = `rgba(255,255,255,${1 - s / 0.55})`;
      ctx.lineWidth = 60 * (1 - s / 0.55);
      ctx.beginPath();
      ctx.arc(MID.x, MID.y, 80 + out(s / 0.55) * 1000, 0, Math.PI * 2);
      ctx.stroke();
      burst(ctx, MID.x, MID.y, 120, 900, s / 0.55, "#fff");
    }
    // Pieces fly out from the middle, turn around, and find their place in the animal.
    cells.forEach((cell, i) => {
      const u = inOut(during(s, chance(i + 200) * 0.22, 0.95));
      const side = ANIMAL.size * cell.size;
      const to = { x: ANIMAL.x + (cell.x + cell.size / 2) * ANIMAL.size, y: MID.y - ANIMAL.size / 2 + (cell.y + cell.size / 2) * ANIMAL.size };
      const way = chance(i + 300) * Math.PI * 2;
      const far = { x: MID.x + Math.cos(way) * 1250, y: MID.y + Math.sin(way) * 1700 };
      const along = (a: number, b: number, c: number) => (1 - u) ** 2 * a + 2 * u * (1 - u) * b + u * u * c;
      const grow = 1 + Math.sin(u * Math.PI) * 1.5;
      ctx.save();
      ctx.translate(along(MID.x, far.x, to.x), along(MID.y, far.y, to.y));
      ctx.rotate((1 - u) * (chance(i + 400) - 0.5) * 14);
      ctx.scale(grow, grow);
      ctx.fillStyle = "#fbfbf9";
      ctx.fillRect(-side / 2 + 1, -side / 2 + 1, side - 2, side - 2);
      ctx.drawImage(small[cell.photo]!, -side / 2 + 6, -side / 2 + 6, side - 12, side - 12);
      ctx.restore();
    });
    ctx.restore();
    say(ctx, WRAP_RESULT_INTRO[locale], 230, { size: 120, max: 980, rows: 1, color: "#fff" }, t, 3.4, 0.5);
    // The finalists' names take turns, faster and faster.
    const flick = during(t, 3.8, FLASH - 3.8);
    if (flick) {
      const turn = Math.floor(3 * flick + 9 * flick ** 2.4);
      const id = rivals[turn % rivals.length]!;
      say(ctx, rivals.length > 1 ? resultOf(id)[locale].ten : "???", 1490, { size: 190, max: 940, rows: 1, color: "#fff" }, t, 3.8, 0.01);
    }
  };

  const after = (ctx: Ctx, t: number) => {
    const s = t - FLASH;
    const hit = (1 - clamp(s / 0.35)) * 30;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, REVEAL_W, REVEAL_H);
    ctx.save();
    ctx.translate((chance(Math.floor(t * 30)) - 0.5) * hit, (chance(Math.floor(t * 30) + 9) - 0.5) * hit);
    // The day's prints rain down both sides behind the animal.
    photos.forEach((pic, i) => {
      const deep = 0.5 + chance(i + 610) * 0.25;
      const y = -260 - chance(i + 620) * 1500 + s * 620 * deep;
      const loop = ((y + 300) % 1900) - 300;
      const x = (i % 2 ? 1 : 0) * REVEAL_W + (i % 2 ? -1 : 1) * (chance(i + 630) * 80 - 40);
      if (y > -260) shop.print(ctx, { pic }, { kind: "square", w: 300, cx: x, cy: loop, deg: (chance(i + 640) - 0.5) * 60 + Math.sin(t * 1.6 + i) * 9 }, { scale: deep });
    });
    ctx.fillStyle = "#0d0d0d";
    ctx.fill(torn(mix(REVEAL_H + 60, EDGE, out(clamp(s / 0.3)))));
    burst(ctx, REVEAL_W / 2, ANIMAL.y + ANIMAL.size / 2, 330, 860, s / 0.7, "#111");
    const slam = clamp(s / 0.26);
    const pop = mix(1.9, 1, out(slam)) * (1 + 0.05 * Math.sin(clamp((s - 0.26) / 0.3) * Math.PI));
    const drift = 1 + 0.035 * inOut(clamp(s / 5));
    const move = jitter(t);
    ctx.save();
    ctx.translate(REVEAL_W / 2, ANIMAL.y + ANIMAL.size / 2);
    ctx.rotate((move.deg * Math.PI) / 180);
    ctx.scale(pop * drift, pop * drift);
    ctx.drawImage(whole.el, -ANIMAL.size / 2, -ANIMAL.size / 2, ANIMAL.size, ANIMAL.size);
    ctx.restore();
    for (let i = 0; i < 46; i++) {
      // Torn paper, thrown up from the edge and falling back.
      const v = chance(i + 700);
      const x = REVEAL_W / 2 + (chance(i + 710) - 0.5) * 1500 * Math.min(1.2, s) + (chance(i + 720) - 0.5) * 500;
      const y = EDGE - (900 + v * 900) * s + 950 * s * s;
      if (y > REVEAL_H || s > 3) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * (4 + v * 6));
      ctx.scale(1, Math.cos(t * (5 + v * 5)));
      ctx.fillStyle = y > EDGE ? "#fff" : "#0d0d0d";
      ctx.fillRect(-13, -9, 26, 18);
      ctx.restore();
    }
    say(ctx, WRAP_RESULT_INTRO[locale], 160, { size: 104, max: 800, rows: 1, color: "#111" }, t, 0, 0.1);
    const land = clamp((s - 0.12) / 0.2);
    if (land > 0 && land < 1) {
      const size = mix(2.6, 1, out(land));
      ctx.save();
      ctx.globalAlpha = land;
      ctx.translate(REVEAL_W / 2, 1300);
      ctx.scale(size, size);
      ctx.translate(-REVEAL_W / 2, -1300);
      say(ctx, name, 1175, { size: 236, max: 960, rows: 1, color: "#fff" }, t, 0, 0.1);
      ctx.restore();
    }
    if (land === 1) say(ctx, name, 1175, { size: 236, max: 960, rows: 1, color: "#fff" }, t, FLASH + 0.3, 0.01, true);
    say(ctx, reason, 1530, { size: 56, font: PEN, max: 940, rows: 4, lead: 1.2, color: "#fff" }, t, FLASH + 0.9, 0.9);
    if (logo) {
      ctx.globalAlpha = during(t, FLASH + 1.2, 0.3);
      ctx.drawImage(logo.el, 420, 1790, 240, (240 * logo.h) / logo.w);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    const flash = 1 - during(t, FLASH, 0.3);
    if (flash) {
      ctx.fillStyle = `rgba(255,255,255,${flash})`;
      ctx.fillRect(0, 0, REVEAL_W, REVEAL_H);
    }
  };

  return (ctx, t) => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (t < FLASH) before(ctx, t);
    else after(ctx, t);
  };
}

/** Everything under an uneven, torn-paper line. */
function torn(y: number): Path2D {
  const path = new Path2D();
  path.moveTo(0, REVEAL_H);
  for (let i = 0; i <= 30; i++) path.lineTo((i / 30) * REVEAL_W, y + (chance(i + 500) - 0.5) * 26);
  path.lineTo(REVEAL_W, REVEAL_H);
  path.closePath();
  return path;
}

/** A photo cut square once, so eighty pieces a frame stay cheap. */
function square(pic: Picture, side: number): CanvasImageSource {
  const made = makeCanvas(side, side);
  if (!made) return pic.el;
  drawCover(made.ctx, pic, 0, 0, made.canvas.width, made.canvas.height, 0.3);
  return made.canvas;
}
