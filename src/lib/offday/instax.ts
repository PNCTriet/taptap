/** Instax prints, marker writing and marker strokes for the wrap. Black and white: the colour is in the photos. */
import { drawCover, makeCanvas, type Picture } from "@/lib/offday/canvas-kit";

type Ctx = CanvasRenderingContext2D;

export const MARKER = '"Offday Marker", "Quicksand", sans-serif';
export const PEN = '"Offday Pen", "Quicksand", sans-serif';
export const PLAIN = '"Be Vietnam Pro", "Quicksand", sans-serif';
const INK = "#111";

let ready: Promise<void> | null = null;
/** Loads the handwriting once. Canvas falls back to Quicksand if a file fails. */
export function loadInstaxFonts(): Promise<void> {
  ready ??= Promise.all([
    ...([["Offday Marker", "Mansalva"], ["Offday Pen", "Mynerve"]] as const).map(async ([name, file]) => {
      document.fonts.add(await new FontFace(name, `url(/offday/wrap/${file}.woff2)`).load());
    }),
    document.fonts.load('500 34px "Be Vietnam Pro"', "Đi chơi được nghỉ"),
  ]).then(
    () => undefined,
    () => {
      ready = null;
    }
  );
  return ready;
}

/* ---- timing, seconds inside the 6 s loop ---- */

export type Span = readonly [number, number];
const between = (t: number, [a, b]: Span) => Math.max(0, Math.min(1, (t - a) / (b - a)));

/** Written part of a line, as [from, to] of its width. Whole at 0, wiped at half a second, written again in `span`. */
export function written(t: number, span?: Span): Span {
  if (!span || t < 0.5) return [0, 1];
  if (t < 0.75) return [(t - 0.5) / 0.25, 1];
  return [0, between(t, span)];
}

/** A print landing: hidden after half a second, then dropped in `span`. */
export function landed(t: number, span?: Span): { alpha: number; scale: number; deg: number } {
  if (!span || t < 0.5) return { alpha: 1, scale: 1, deg: 0 };
  if (t < span[0]) return { alpha: 0, scale: 1, deg: 0 };
  const left = 1 - between(t, span);
  return { alpha: Math.min(1, (t - span[0]) / 0.03), scale: 1 + 0.12 * left, deg: 4 * left };
}

/** How much of the grey undeveloped layer still covers a photo. */
export const undeveloped = (t: number, span?: Span) => (!span || t < 0.5 ? 0 : 1 - between(t, span));

/** Three held poses, five a second: writing never stands quite still. Loops every 0.6 s. */
export function jitter(t: number): { x: number; y: number; deg: number } {
  return [{ x: 0, y: 0, deg: 0 }, { x: 1.5, y: -1, deg: 0.35 }, { x: -1, y: 1.5, deg: -0.4 }][Math.floor(t * 5 + 1e-6) % 3]!;
}

/* ---- prints ---- */

export type CardKind = "tall" | "wide" | "square";

/** Paper and picture area of a print, from its width. */
export function cardBox(kind: CardKind, w: number) {
  if (kind === "wide") return { w, h: w * 0.628, px: w * 0.17, py: w * 0.047, pw: w * 0.755, ph: w * 0.534 };
  if (kind === "square") return { w, h: w * 1.2, px: w * 0.06, py: w * 0.065, pw: w * 0.88, ph: w * 0.9 };
  return { w, h: w * 1.58, px: w * 0.065, py: w * 0.08, pw: w * 0.87, ph: w * 1.172 };
}

/** What a print shows: a photo, a closer black and white look at one, a line drawing, or a picture that fills the frame uncut. */
export type Look = "photo" | "close" | "drawn" | "whole";
export type Face = { pic: Picture | null; look?: Look };

const MARGIN = 64;

/** Prints are painted once per size and picture, then only placed: 30 redraws a second stay cheap. */
export class PrintShop {
  private made = new Map<string, HTMLCanvasElement>();
  private ids = new WeakMap<object, number>();
  private count = 0;
  constructor(private scale: number) {}

  private idOf(pic: Picture | null): number {
    if (!pic) return 0;
    const el = pic.el as object;
    if (!this.ids.has(el)) this.ids.set(el, ++this.count);
    return this.ids.get(el)!;
  }

  private keep(key: string, w: number, h: number, paint: (ctx: Ctx) => void): HTMLCanvasElement | null {
    const old = this.made.get(key);
    if (old) return old;
    const made = makeCanvas(Math.ceil(w * this.scale), Math.ceil(h * this.scale));
    if (!made) return null;
    made.ctx.scale(this.scale, this.scale);
    paint(made.ctx);
    this.made.set(key, made.canvas);
    return made.canvas;
  }

  private paper(kind: CardKind, w: number) {
    const box = cardBox(kind, w);
    return this.keep(`p${kind}${w}`, box.w + MARGIN * 2, box.h + MARGIN * 2, (ctx) => {
      ctx.fillStyle = "#fbfbf9";
      ctx.beginPath();
      ctx.roundRect(MARGIN, MARGIN, box.w, box.h, w * 0.022);
      // Canvas shadows ignore the transform, so they are sized for the output.
      for (const [blur, y, alpha] of [[34, 16, 0.16], [5, 2, 0.16], [1, 0, 0.2]] as const) {
        ctx.shadowColor = `rgba(0,0,0,${alpha})`;
        ctx.shadowBlur = blur * this.scale;
        ctx.shadowOffsetY = y * this.scale;
        ctx.fill();
      }
    });
  }

  private photo(face: Face, kind: CardKind, w: number) {
    const { pw, ph } = cardBox(kind, w);
    return this.keep(`f${this.idOf(face.pic)}${face.look ?? ""}${kind}${w}`, pw, ph, (ctx) => {
      const uncut = face.look === "drawn" ? 0.72 : face.look === "whole" ? 0.94 : 0;
      ctx.fillStyle = uncut ? "#f1f1ef" : "#d3d5d3";
      ctx.fillRect(0, 0, pw, ph);
      if (face.pic && uncut) {
        const k = Math.min((pw * uncut) / face.pic.w, (ph * uncut) / face.pic.h);
        ctx.drawImage(face.pic.el, (pw - face.pic.w * k) / 2, (ph - face.pic.h * k) / 2, face.pic.w * k, face.pic.h * k);
      } else if (face.pic) {
        const close = face.look === "close";
        if (close) {
          // The middle of the photo, a bit above centre, where people stand.
          const k = 1.7;
          drawCover(ctx, face.pic, (pw * (1 - k)) / 2, ph * (1 - k) * 0.42, pw * k, ph * k, 0.32);
        } else drawCover(ctx, face.pic, 0, 0, pw, ph, kind === "wide" ? 0.36 : 0.32);
        // A little lighter and less saturated, like instant film. Blended, because Safari has no canvas filters.
        ctx.globalCompositeOperation = "saturation";
        ctx.fillStyle = close ? "#808080" : "rgba(128,128,128,.1)";
        ctx.fillRect(0, 0, pw, ph);
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = "rgba(255,255,255,.05)";
        ctx.fillRect(0, 0, pw, ph);
        ctx.globalCompositeOperation = "source-over";
        const gloss = ctx.createLinearGradient(0, 0, pw * 0.38, ph * 0.5);
        gloss.addColorStop(0, "rgba(255,255,255,.16)");
        gloss.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gloss;
        ctx.fillRect(0, 0, pw, ph);
      }
      const edge = w * 0.03;
      for (const [x0, y0, x1, y1] of [[0, 0, edge, 0], [pw, 0, pw - edge, 0], [0, 0, 0, edge], [0, ph, 0, ph - edge]] as const) {
        const shade = ctx.createLinearGradient(x0, y0, x1, y1);
        shade.addColorStop(0, "rgba(0,0,0,.16)");
        shade.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, pw, ph);
      }
    });
  }

  /** One print, centred on (cx, cy). Writing goes on top with `caption`. */
  print(
    ctx: Ctx,
    face: Face,
    at: { kind: CardKind; cx: number; cy: number; w: number; deg: number },
    look: { alpha?: number; scale?: number; deg?: number; grey?: number } = {},
    after?: (ctx: Ctx) => void
  ) {
    const alpha = look.alpha ?? 1;
    if (alpha <= 0) return;
    const box = cardBox(at.kind, at.w);
    const paper = this.paper(at.kind, at.w);
    const photo = this.photo(face, at.kind, at.w);
    if (!paper || !photo) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(at.cx, at.cy);
    ctx.rotate(((at.deg + (look.deg ?? 0)) * Math.PI) / 180);
    ctx.scale(look.scale ?? 1, look.scale ?? 1);
    ctx.translate(-box.w / 2, -box.h / 2);
    ctx.drawImage(paper, -MARGIN, -MARGIN, box.w + MARGIN * 2, box.h + MARGIN * 2);
    ctx.drawImage(photo, box.px, box.py, box.pw, box.ph);
    if (look.grey) {
      ctx.globalAlpha = alpha * look.grey;
      ctx.fillStyle = "#d3d5d3";
      ctx.fillRect(box.px, box.py, box.pw, box.ph);
      ctx.globalAlpha = alpha;
    }
    after?.(ctx);
    ctx.restore();
  }
}

/* ---- writing ---- */

export type Writing = {
  size: number;
  font?: string;
  weight?: number;
  /** Widest a line may be. Longer lines wrap, then shrink. */
  max: number;
  rows: number;
  lead?: number;
  align?: "left" | "center" | "right";
  color?: string;
};

export type Fitted = { lines: string[]; size: number; widths: number[] };

const fontOf = (w: Writing, size = w.size) => `${w.weight ?? 400} ${size}px ${w.font ?? MARKER}`;

/** Breaks a text the way it was written, wrapping and then shrinking what does not fit. */
export function fitWriting(ctx: Ctx, text: string, w: Writing): Fitted {
  const wide = (value: string) => ctx.measureText(value).width;
  let size = w.size;
  let lines: string[] = [];
  for (;;) {
    ctx.font = fontOf(w, size);
    lines = [];
    for (const row of text.split("\n")) {
      let line = "";
      for (const word of row.trim().split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && wide(next) > w.max) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      if (line) lines.push(line);
    }
    if ((lines.length <= w.rows && lines.every((line) => wide(line) <= w.max)) || size <= w.size * 0.45) break;
    size *= 0.94;
  }
  lines = lines.slice(0, w.rows);
  return { lines, size, widths: lines.map(wide) };
}

/** Writes the lines from (0, 0) down, each one wiped on from left to right in turn. */
export function write(ctx: Ctx, fitted: Fitted, w: Writing, [from, to]: Span = [0, 1]) {
  const { lines, size, widths } = fitted;
  if (to <= from) return;
  const lead = size * (w.lead ?? 1.12);
  ctx.font = fontOf(w, size);
  ctx.fillStyle = w.color ?? INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText("Ắg");
  const up = m.fontBoundingBoxAscent ?? size * 0.95;
  const down = m.fontBoundingBoxDescent ?? size * 0.3;
  const total = widths.reduce((sum, v) => sum + v, 0) || 1;
  let done = 0;
  lines.forEach((line, i) => {
    const wide = widths[i]!;
    const a = Math.max(0, Math.min(1, (from * total - done) / wide));
    const b = Math.max(0, Math.min(1, (to * total - done) / wide));
    done += wide;
    if (b <= a) return;
    const x = w.align === "center" ? -wide / 2 : w.align === "right" ? -wide : 0;
    const base = i * lead + (lead - up - down) / 2 + up;
    ctx.save();
    if (a > 0 || b < 1) {
      ctx.beginPath();
      const pad = size * 0.3;
      ctx.rect(x - pad + a * (wide + pad), base - size * 1.4, (b - a) * (wide + pad) + (a > 0 ? pad : 0), size * 2.1);
      ctx.clip();
    }
    ctx.fillText(line, x, base);
    ctx.restore();
  });
}

/* ---- marker strokes ---- */

type Pt = readonly [number, number];

function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A smooth line through the points. */
function curve(p: Pt[]): Pt[] {
  const at = (i: number) => p[Math.min(Math.max(i, 0), p.length - 1)]!;
  const out: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(2, Math.floor(Math.hypot(c[0] - b[0], c[1] - b[1]) / 15));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const mix = (j: 0 | 1) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([mix(0), mix(1)]);
    }
  }
  out.push(p[p.length - 1]!);
  return out;
}

/** One marker stroke as a filled shape, a bit thicker here and thinner there. */
function stroke(points: Pt[], width: number, seed: number): Path2D {
  const line = curve(points);
  const next = random(seed);
  const slow = (every: number) => {
    const keys = Array.from({ length: Math.ceil(line.length / every) + 2 }, () => next() * 2 - 1);
    return (i: number) => {
      const s = (i % every) / every;
      const u = s * s * (3 - 2 * s);
      const k = Math.floor(i / every);
      return keys[k]! * (1 - u) + keys[k + 1]! * u;
    };
  };
  const [dx, dy, dw] = [slow(6), slow(6), slow(5)];
  const wob = line.map(([x, y], i): Pt => [x + dx(i) * width * 0.13, y + dy(i) * width * 0.13]);
  const left: Pt[] = [];
  const right: Pt[] = [];
  wob.forEach(([x, y], i) => {
    const a = wob[Math.max(0, i - 1)]!;
    const b = wob[Math.min(wob.length - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const end = Math.min(i, wob.length - 1 - i);
    const half = (width / 2) * (1 + 0.2 * dw(i)) * (0.62 + 0.38 * Math.min(1, end / 2));
    const nx = ((b[1] - a[1]) / len) * half;
    const ny = ((b[0] - a[0]) / len) * half;
    left.push([x - nx, y + ny]);
    right.push([x + nx, y - ny]);
  });
  const ring = [...left, ...right.reverse()];
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const path = new Path2D();
  path.moveTo(...mid(ring[ring.length - 1]!, ring[0]!));
  ring.forEach((p, i) => path.quadraticCurveTo(p[0], p[1], ...mid(p, ring[(i + 1) % ring.length]!)));
  return path;
}

const takes = (strokes: Pt[][], width: number, seed: number) =>
  [0, 1, 2].map((take) => strokes.map((points, i) => stroke(points, width, seed * 100 + take * 10 + i)));

let marks: { line: Path2D[][]; heart: Path2D[][] } | null = null;
/** Drawn at 600 px wide (double underline) and 100 px wide (heart). */
function shapes() {
  marks ??= {
    line: takes([[[0, 48], [180, 22], [390, 20], [570, 0]], [[560, 16], [340, 42], [150, 54]]], 11, 3),
    heart: takes([[[0, -25], [-25, -62], [-62, -50], [-62, -10], [-30, 30], [0, 62], [30, 28], [62, -12], [60, -50], [25, -62], [2, -24]]], 11, 5),
  };
  return marks;
}

export function underline(ctx: Ctx, x: number, y: number, wide: number, t: number, [from, to]: Span, color = "#000") {
  if (to <= from) return;
  const k = wide / 570;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(-20 + from * (wide + 40), -30, (to - from) * (wide + 40), 130);
  ctx.clip();
  ctx.scale(k, 1);
  ctx.fillStyle = color;
  for (const path of shapes().line[Math.floor(t * 5 + 1e-6) % 3]!) ctx.fill(path);
  ctx.restore();
}

export function heart(ctx: Ctx, x: number, y: number, size: number, t: number, grow: number, color = "#000") {
  if (grow <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((size / 100) * grow, (size / 100) * grow);
  ctx.fillStyle = color;
  for (const path of shapes().heart[Math.floor(t * 5 + 1e-6) % 3]!) ctx.fill(path);
  ctx.restore();
}

/** A marker line running twice around a w x h box centred on the origin. `to` is how much of it is drawn. */
export function lasso(ctx: Ctx, w: number, h: number, t: number, to: number, color: string, width = 7) {
  if (to <= 0) return;
  const take = Math.floor(t * 5 + 1e-6) % 3;
  const next = random(take * 97 + 11);
  const off = () => (next() - 0.5) * 16;
  const [x, y] = [w / 2, h / 2];
  const round = (g: number): Pt[] =>
    ([[-x, -y * 0.9], [-x * 0.4, -y], [x * 0.5, -y], [x, -y * 0.86], [x, 0], [x, y * 0.88], [x * 0.4, y], [-x * 0.5, y], [-x, y * 0.84], [-x, 0]] as Pt[]).map(([a, b]) => [a * g + off(), b * g + off()]);
  const line = curve([...round(1), ...round(1.035), [-x * 1.04, -y * 0.8]]);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  line.slice(0, Math.max(2, Math.ceil(line.length * to))).forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
  ctx.stroke();
  ctx.restore();
}

/** Short strokes flying out of a point, like a comic "ta-da". `u` runs 0 to 1. */
export function burst(ctx: Ctx, x: number, y: number, from: number, to: number, u: number, color: string) {
  if (u <= 0 || u >= 1) return;
  const out = 1 - (1 - u) ** 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineWidth = 16 * (1 - u) + 4;
  for (let i = 0; i < 18; i++) {
    const turn = (i / 18) * Math.PI * 2 + (i % 2) * 0.09;
    const long = i % 2 ? 0.6 : 1;
    const a = from + (to - from) * out * long;
    const b = a + (to - from) * 0.34 * (1 - u) * long;
    ctx.beginPath();
    ctx.moveTo(Math.cos(turn) * a, Math.sin(turn) * a);
    ctx.lineTo(Math.cos(turn) * b, Math.sin(turn) * b);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---- the line under a print ---- */

const captionWriting = (kind: CardKind, w: number): Writing => ({
  size: kind === "square" ? w * 0.1 : w * 0.13,
  max: w * 0.9,
  rows: 2,
  lead: 1.06,
  align: "center",
});

/** Writes on the white foot, from inside `print`. `fit` may keep the measuring for the next frame. */
export function caption(
  ctx: Ctx,
  kind: CardKind,
  w: number,
  said: string | undefined,
  t: number,
  ink: Span | undefined,
  still = false,
  fit: (text: string, writing: Writing) => Fitted = (text, writing) => fitWriting(ctx, text, writing)
) {
  // Sideways prints have no white foot to write on.
  if (!said || kind === "wide") return;
  const box = cardBox(kind, w);
  const writing = captionWriting(kind, w);
  // A square print has a wide, low foot: one line reads better there.
  const fitted = fit(kind === "square" ? said.replace(/\n/g, " ") : said, writing);
  const foot = box.h - box.py - box.ph;
  const move = still ? { x: 0, y: 0, deg: 0 } : jitter(t);
  ctx.translate(box.w / 2 + move.x, box.py + box.ph + (foot - fitted.lines.length * fitted.size * writing.lead!) / 2 + move.y);
  ctx.rotate(((-1.5 + move.deg) * Math.PI) / 180);
  write(ctx, fitted, writing, written(t, ink));
}
