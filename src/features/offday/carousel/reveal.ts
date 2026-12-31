/**
 * The moment at the last stop: every print of the day flies in on black, breaks into the shape of an animal,
 * and one flash turns the page white and tells the visitor who they are. A 9:16 clip that is watched once.
 */
import { WRAP_RESULT_INTRO } from "@/data/offday/wrap-lines";
import { MOSAIC, cellsOf, mosaicOf, mosaicPhotos } from "@/features/offday/carousel/mosaic";
import type { WrapScene } from "@/features/offday/carousel/scene";
import { drawCover, makeCanvas, tinted, type Picture } from "@/lib/offday/canvas-kit";
import { PEN, PrintShop, burst, fitWriting, jitter, underline, write, type Fitted, type Writing } from "@/lib/offday/instax";

type Ctx = CanvasRenderingContext2D;
export const REVEAL_W = 1080;
export const REVEAL_H = 1920;
export const REVEAL_S = 9.6;
/** The second everything is on screen: the still, and when the buttons come in. */
export const REVEAL_DONE = 7;

const FLASH = 4.7;
const ANIMAL = { x: 150, y: 330, size: 780 };
/** Where the black half begins after the flash. */
const EDGE = 1140;

const clamp = (u: number) => Math.max(0, Math.min(1, u));
const during = (t: number, from: number, long: number) => clamp((t - from) / long);
const out = (u: number) => 1 - (1 - u) ** 3;
const inOut = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const back = (u: number) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;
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
  const cols = photos.length > 9 ? 3 : 2;
  const rows = Math.ceil(photos.length / cols);
  const homes = photos.map((_, i) => ({
    x: REVEAL_W / 2 + ((i % cols) - (cols - 1) / 2) * 318 + (chance(i) - 0.5) * 34,
    y: 1010 + (Math.floor(i / cols) - (rows - 1) / 2) * 326 + (chance(i + 40) - 0.5) * 30,
    deg: (chance(i + 80) - 0.5) * 16,
  }));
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

  const before = (ctx: Ctx, t: number) => {
    ctx.fillStyle = "#0d0d0d";
    ctx.fillRect(0, 0, REVEAL_W, REVEAL_H);
    const shake = during(t, 3.9, FLASH - 3.9) ** 2 * 20;
    ctx.save();
    ctx.translate((chance(Math.floor(t * 30)) - 0.5) * shake, (chance(Math.floor(t * 30) + 9) - 0.5) * shake);

    if (t < 3.2)
      photos.forEach((pic, i) => {
        const home = homes[i]!;
        const fly = during(t, 0.35 + i * 0.13, 0.5);
        const gone = during(t, 2.55 + i * 0.02, 0.22);
        if (!fly || gone >= 1) return;
        const side = i % 2 ? 1 : -1;
        const u = back(fly);
        shop.print(ctx, { pic }, { kind: "square", w: 280, cx: mix(home.x + side * 900, home.x, u), cy: mix(home.y + (chance(i + 7) - 0.5) * 1500, home.y, u), deg: home.deg + (1 - fly) * side * 120 }, { scale: mix(1.7, 1, out(fly)), alpha: 1 - gone });
      });

    // Each print breaks up, and its pieces find their place in the animal.
    if (t > 2.5)
      cells.forEach((cell, i) => {
        const home = homes[cell.photo]!;
        const u = inOut(during(t, 2.55 + chance(i + 200) * 0.45, 0.85));
        const side = ANIMAL.size * cell.size;
        const x = mix(home.x, ANIMAL.x + (cell.x + cell.size / 2) * ANIMAL.size, u);
        const y = mix(home.y, ANIMAL.y + 190 + (cell.y + cell.size / 2) * ANIMAL.size, u);
        const swirl = Math.sin(u * Math.PI) * (chance(i + 300) - 0.5) * 520;
        const grow = 1 + Math.sin(u * Math.PI) * 0.7;
        ctx.save();
        ctx.translate(x + swirl, y - Math.abs(swirl) * 0.5);
        ctx.rotate((1 - u) * (chance(i + 400) - 0.5) * 6);
        ctx.scale(grow, grow);
        ctx.fillStyle = "#fbfbf9";
        ctx.fillRect(-side / 2 + 1, -side / 2 + 1, side - 2, side - 2);
        ctx.drawImage(small[cell.photo]!, -side / 2 + 6, -side / 2 + 6, side - 12, side - 12);
        ctx.restore();
      });
    ctx.restore();
    if (t < 2.6) say(ctx, vi ? `${photos.length} điểm, ${photos.length} tấm` : `${photos.length} stops, ${photos.length} photos`, 150, { size: 104, max: 960, rows: 1, color: "#fff" }, t, 0.2, 0.6);
    else {
      say(ctx, WRAP_RESULT_INTRO[locale], 260, { size: 120, max: 980, rows: 1, color: "#fff" }, t, 2.8, 0.6);
      say(ctx, "???", 1420, { size: 260, max: 900, rows: 1, color: "#fff" }, t, 3.6, 0.4);
    }
  };

  const after = (ctx: Ctx, t: number) => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, REVEAL_W, REVEAL_H);
    const s = t - FLASH;
    ctx.fillStyle = "#0d0d0d";
    ctx.fill(torn(mix(REVEAL_H + 60, EDGE, out(clamp(s / 0.45)))));
    burst(ctx, REVEAL_W / 2, ANIMAL.y + ANIMAL.size / 2, 330, 760, s / 0.8, "#111");
    const pop = mix(1.45, 1, back(clamp(s / 0.4)));
    const drift = 1 + 0.03 * inOut(clamp(s / 5));
    const move = jitter(t);
    ctx.save();
    ctx.translate(REVEAL_W / 2, ANIMAL.y + ANIMAL.size / 2);
    ctx.rotate((move.deg * Math.PI) / 180);
    ctx.scale(pop * drift, pop * drift);
    ctx.drawImage(whole.el, -ANIMAL.size / 2, -ANIMAL.size / 2, (ANIMAL.size * whole.w) / MOSAIC, (ANIMAL.size * whole.h) / MOSAIC);
    ctx.restore();
    say(ctx, WRAP_RESULT_INTRO[locale], 180, { size: 120, max: 980, rows: 1, color: "#111" }, t, 0, 0.1);
    say(ctx, name, 1175, { size: 236, max: 960, rows: 1, color: "#fff" }, t, FLASH + 0.3, 0.7, true);
    say(ctx, reason, 1470, { size: 58, font: PEN, max: 940, rows: 4, lead: 1.2, color: "#fff" }, t, FLASH + 1.4, 0.9);
    if (logo) {
      ctx.globalAlpha = during(t, FLASH + 1.2, 0.3);
      ctx.drawImage(logo.el, 420, 1790, 240, (240 * logo.h) / logo.w);
      ctx.globalAlpha = 1;
    }
    const flash = 1 - during(t, FLASH, 0.35);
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
