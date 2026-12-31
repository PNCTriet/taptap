/** Paints the wrap: Instax prints and marker writing on white, or on black for the album of the eighth stop. */
import { layoutWrap, type Card, type Note, type Slide } from "@/features/offday/carousel/layout";
import { LOOP_S, SLIDE_H, SLIDE_W } from "@/features/offday/carousel/plan";
import type { WrapScene } from "@/features/offday/carousel/scene";
import { mosaicOf } from "@/features/offday/carousel/mosaic";
import { makeCanvas, tinted, type Picture } from "@/lib/offday/canvas-kit";
import { PrintShop, caption, cardBox, fitWriting, heart, jitter, landed, lasso, underline, undeveloped, write, written, type Face, type Fitted, type Writing } from "@/lib/offday/instax";
import { liveFrame } from "@/lib/offday/live-photo";

type Ctx = CanvasRenderingContext2D;
type Locale = "en" | "vi";

/** One slide, ready to paint at one size. Texts are measured and prints are made once. */
export type SlideLayers = { slide: Slide; shop: PrintShop; base: HTMLCanvasElement; fitted: Map<string, Fitted>; ink: string; paper: string; logo: Picture | null };

export function slideLayers(scene: WrapScene, index: number, scale: number, locale: Locale): SlideLayers {
  const slide = layoutWrap(scene, locale)[index]!;
  const made = makeCanvas(SLIDE_W * scale, SLIDE_H * scale)!;
  const { dark } = scene.plan;
  const layers: SlideLayers = {
    slide,
    shop: new PrintShop(scale),
    base: made.canvas,
    fitted: new Map(),
    ink: dark ? "#fff" : "#111",
    paper: dark ? "#0d0d0d" : "#fff",
    logo: scene.logo && dark ? tinted(scene.logo, "#fff") : scene.logo,
  };
  const { ctx } = made;
  ctx.fillStyle = layers.paper;
  ctx.fillRect(0, 0, made.canvas.width, made.canvas.height);
  ctx.scale(scale, scale);
  for (const card of slide.cards) if (card.still) paintCard(ctx, scene, layers, card, 0);
  if (slide.logo && layers.logo) ctx.drawImage(layers.logo.el, slide.logo.x, slide.logo.y, slide.logo.w, (slide.logo.w * layers.logo.h) / layers.logo.w);
  for (const note of slide.notes) if (note.still && !note.ink) paintNote(ctx, layers, note, 0);
  return layers;
}

function fit(ctx: Ctx, layers: SlideLayers, text: string, writing: Writing): Fitted {
  const key = `${writing.size}|${writing.max}|${text}`;
  const old = layers.fitted.get(key);
  if (old) return old;
  const fitted = fitWriting(ctx, text, writing);
  layers.fitted.set(key, fitted);
  return fitted;
}

function faceOf(scene: WrapScene, card: Card, t: number): Face {
  if (card.mosaic) return { pic: mosaicOf(scene, card.mosaic), look: "whole" };
  if (card.extra) return { pic: card.extra.pic, look: card.extra.look };
  const stop = scene.stops[card.stop ?? ""];
  return { pic: stop ? liveFrame(stop.live, t) : null };
}

function paintCard(ctx: Ctx, scene: WrapScene, layers: SlideLayers, card: Card, t: number) {
  const land = landed(t, card.pop);
  const said = card.key ? scene.words[card.key]?.text[0] : card.label;
  layers.shop.print(ctx, faceOf(scene, card, t), card, { ...land, grey: undeveloped(t, card.develop) }, () =>
{
    caption(ctx, card.kind, card.w, said, t, card.ink, card.still, (text, writing) => fit(ctx, layers, text, writing));
  });
  // On black, a white line runs around each photo once it has landed.
  if (layers.ink !== "#fff" || card.still || !land.alpha) return;
  const from = (card.pop?.[1] ?? 0.8) + 0.4;
  const box = cardBox(card.kind, card.w);
  ctx.save();
  ctx.translate(card.cx, card.cy);
  ctx.rotate((card.deg * Math.PI) / 180);
  // The line moves, so it has to stay clear of the slide joins.
  const turn = Math.abs((card.deg * Math.PI) / 180);
  const spare = Math.min(card.cx, SLIDE_W - card.cx) - 24 - Math.sin(turn) * (box.h / 2 + 17) * 1.04;
  lasso(ctx, Math.min(box.w + 34, (spare * 2) / 1.04), box.h + 34, t, t < 0.5 ? 1 : Math.max(0, Math.min(1, (t - from) / 0.9)), layers.ink);
  ctx.restore();
}

function paintNote(ctx: Ctx, layers: SlideLayers, note: Note, t: number) {
  const fitted = fit(ctx, layers, note.text, note.writing);
  const move = note.still ? { x: 0, y: 0, deg: 0 } : jitter(t);
  ctx.save();
  ctx.translate(note.x + move.x, note.y + move.y);
  ctx.rotate(((note.deg + move.deg) * Math.PI) / 180);
  write(ctx, fitted, { ...note.writing, color: layers.ink }, written(t, note.ink));
  if (note.underline && fitted.widths.length) {
    const wide = fitted.widths[fitted.widths.length - 1]!;
    underline(ctx, 4, fitted.lines.length * fitted.size * (note.writing.lead ?? 1.12) + 14, wide, t, written(t, note.underline), layers.ink);
  }
  ctx.restore();
}

/** One frame. `seconds` runs on a 6 s loop, and 0 is complete, so the first frame works as the cover image. */
export function paintSlide(ctx: Ctx, scene: WrapScene, layers: SlideLayers, seconds: number, scale: number) {
  const t = seconds % LOOP_S;
  const { slide } = layers;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(layers.base, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  for (const card of slide.cards) if (!card.still) paintCard(ctx, scene, layers, card, t);
  for (const note of slide.notes) if (!note.still || note.ink) paintNote(ctx, layers, note, t);
  for (const mark of slide.hearts) heart(ctx, mark.x, mark.y, mark.size, t, t < 0.5 ? 1 : t < mark.at[0] ? 0 : Math.min(1, (t - mark.at[0]) / (mark.at[1] - mark.at[0])), layers.ink);
  const drawing = slide.drawing && scene.animals[slide.drawing.id];
  if (slide.drawing && drawing) {
    const land = landed(t, slide.drawing.pop);
    const move = jitter(t);
    const { x, y, w } = slide.drawing;
    ctx.save();
    ctx.globalAlpha = land.alpha;
    ctx.translate(x + w / 2 + move.x, y + w / 2 + move.y);
    ctx.scale(land.scale, land.scale);
    ctx.rotate(((move.deg * 2 + land.deg) * Math.PI) / 180);
    ctx.drawImage(drawing.el, -w / 2, -w / 2, w, w);
    ctx.restore();
  }
}
