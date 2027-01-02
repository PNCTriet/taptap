/**
 * Pose-frame and trend-collage stills.
 * The collage is a two-panel print: a halftone portrait inside a black starburst
 * on warm yellow, then the same portrait with a yellow starburst reading
 * "Distorted memory", plus loose pale doodles.
 */
import { POSE_VIEWBOX, posePathsFor } from "./pose-paths";

const YELLOW = "#F7D154";
const INK = "#1a1a1a";
const PAPER = "#fffdf8";
const PALE = "#fffdf6";

export type PhotoMode = "pose" | "collage";

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function starPath(cx: number, cy: number, spikes: number, outer: number, inner: number, salt: number): Path2D {
  const p = new Path2D();
  const n = spikes * 2;
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const wobble = 0.84 + ((Math.sin(salt * 3.1 + i * 2.7) + 1) / 2) * 0.3;
    const r = (i % 2 === 0 ? outer : inner) * wobble;
    const stretch = i % 5 === 0 ? 1.08 : i % 3 === 0 ? 0.94 : 1;
    const x = cx + Math.cos(ang) * r * stretch;
    const y = cy + Math.sin(ang) * r * 0.93;
    if (i === 0) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}

function coverCanvas(img: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  // Sit a little high so a face stays in frame instead of the crop centring on the legs.
  ctx.drawImage(img, (w - dw) / 2, (h - dh) * 0.16, dw, dh);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    let y = d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114;
    y = (y - 124) * 1.35 + 124;
    const v = y < 0 ? 0 : y > 255 ? 255 : y;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(id, 0, 0);
  return c;
}

/** Newsprint dots. Larger dots in the shadows. Brick-shifted rows so it isn't a screen grid. */
function halftone(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, dx: number, dy: number, dw: number, dh: number, gap: number) {
  const sctx = src.getContext("2d");
  if (!sctx) return;
  const data = sctx.getImageData(0, 0, src.width, src.height).data;
  ctx.fillStyle = INK;
  const cols = Math.ceil(dw / gap);
  const rows = Math.ceil(dh / gap);
  for (let row = 0; row < rows; row++) {
    const y = dy + row * gap + gap * 0.5;
    const xoff = row % 2 === 0 ? 0 : gap * 0.45;
    for (let col = 0; col < cols; col++) {
      const x = dx + col * gap + gap * 0.5 + xoff;
      if (x > dx + dw) continue;
      const sx = Math.min(src.width - 1, Math.max(0, Math.floor(((x - dx) / dw) * src.width)));
      const sy = Math.min(src.height - 1, Math.max(0, Math.floor(((y - dy) / dh) * src.height)));
      const lum = data[(sy * src.width + sx) * 4]! / 255;
      const darkness = 1 - lum;
      const r = gap * 0.52 * Math.sqrt(darkness);
      if (r < 0.45) continue;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

type Glyph = { w: number; strokes: Array<Array<[number, number]>> };

/** Scrawled letters for the exact phrase. y grows downward, baseline near 12. */
const GLYPH: Record<string, Glyph> = {
  D: {
    w: 8.2,
    strokes: [
      [[1.1, 0.6], [0.7, 4], [1.2, 8.4], [0.9, 12.2]],
      [[1.2, 1.1], [4.4, 0.2], [6.8, 2.6], [6.2, 6.1], [7.1, 9.4], [4.6, 12.4], [1.1, 11.6]],
    ],
  },
  i: {
    w: 3.2,
    strokes: [
      [[1.6, 0.4], [1.9, 1.5]],
      [[1.5, 3.6], [1.2, 7.2], [1.8, 12]],
    ],
  },
  s: {
    w: 6.2,
    strokes: [[[5.2, 1.6], [3.2, 0.4], [1.2, 2.2], [1.8, 4.6], [4.4, 6.2], [5.6, 8.8], [4.2, 11.6], [1.4, 12.4], [0.8, 10.6]]],
  },
  t: {
    w: 5.4,
    strokes: [
      [[2.6, 0.2], [2.2, 4.4], [2.5, 8.8], [3.2, 12.2]],
      [[0.6, 3.4], [2.4, 2.8], [4.8, 3.6]],
    ],
  },
  o: {
    w: 6.4,
    strokes: [[[3.2, 3.2], [1.2, 4.6], [1.4, 8.2], [3.2, 12.2], [5.4, 10.6], [5.6, 6.2], [4.2, 3.4], [2.4, 3.6]]],
  },
  r: {
    w: 5.2,
    strokes: [
      [[1.2, 3.4], [1.4, 7.6], [1.1, 12.2]],
      [[1.4, 5.2], [2.8, 3.6], [4.6, 3.8], [5.2, 5.4]],
    ],
  },
  e: {
    w: 6,
    strokes: [
      [[5.2, 6.4], [3.2, 5.2], [1.2, 6.6], [1.4, 9.6], [3.4, 12.2], [5.4, 10.4]],
      [[1.6, 6.8], [3.2, 4.2], [5, 4.6]],
    ],
  },
  m: {
    w: 8.6,
    strokes: [
      [[0.8, 12.2], [1.1, 7.4], [0.9, 3.8]],
      [[1, 5.6], [2.4, 3.4], [3.6, 5.2], [3.4, 12]],
      [[3.5, 5.4], [5, 3.2], [6.6, 5.4], [6.2, 12.2]],
    ],
  },
  y: {
    w: 6.2,
    strokes: [
      [[0.8, 3.6], [2.2, 7.4], [3.2, 11.6]],
      [[5.6, 3.4], [4.2, 7.2], [3.2, 11.4], [2.2, 14.2], [1.2, 15.4]],
    ],
  },
  d: {
    w: 6.4,
    strokes: [
      [[4.8, 0.2], [5.1, 4.2], [4.8, 8.6], [4.5, 12.1]],
      [[4.8, 5.8], [2.6, 4.6], [1.1, 7], [1.3, 9.8], [3, 12.1], [4.8, 10.2]],
    ],
  },
};

function trace(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, ox: number, oy: number, s: number) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(ox + pts[0]![0] * s, oy + pts[0]![1] * s);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i]!;
    const [nx, ny] = pts[i + 1]!;
    ctx.quadraticCurveTo(ox + x * s, oy + y * s, ox + ((x + nx) / 2) * s, oy + ((y + ny) / 2) * s);
  }
  const last = pts[pts.length - 1]!;
  ctx.lineTo(ox + last[0] * s, oy + last[1] * s);
  ctx.stroke();
}

function drawScrawl(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, s: number) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2.2, s * 0.42);
  let pen = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === " ") {
      pen += s * 2.4;
      continue;
    }
    const g = GLYPH[ch];
    if (!g) continue;
    const jy = Math.sin(i * 2.2 + text.length) * s * 0.35;
    const rot = Math.sin(i * 1.7) * 0.06;
    ctx.save();
    ctx.translate(pen, y + jy);
    ctx.rotate(rot);
    for (const stroke of g.strokes) trace(ctx, stroke, 0, 0, s);
    ctx.restore();
    pen += g.w * s * (0.92 + (i % 3) * 0.03);
  }
  ctx.restore();
  return pen - x;
}

function squiggle(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, amp: number, salt: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  const steps = 7;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x + len * t;
    const py = y + Math.sin(t * 6 + salt) * amp * (0.7 + (i % 2) * 0.4);
    const cx = x + len * (t - 0.08);
    const cy = y + Math.cos(t * 5 + salt) * amp;
    ctx.quadraticCurveTo(cx, cy, px, py);
  }
  ctx.stroke();
}

function blobCreature(ctx: CanvasRenderingContext2D, x: number, y: number, salt: number) {
  ctx.beginPath();
  const rx = 16 + (salt % 5);
  const ry = 12 + ((salt * 3) % 4);
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const wob = 0.78 + ((Math.sin(salt + i) + 1) / 2) * 0.4;
    const px = x + Math.cos(a) * rx * wob;
    const py = y + Math.sin(a) * ry * wob;
    if (i === 0) ctx.moveTo(px, py);
    else {
      const a2 = ((i - 0.45) / 8) * Math.PI * 2;
      ctx.quadraticCurveTo(x + Math.cos(a2) * rx, y + Math.sin(a2) * ry, px, py);
    }
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x - 5, y - 2, 1.3, 0, Math.PI * 2);
  ctx.arc(x + 5, y - 3, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 4);
  ctx.quadraticCurveTo(x + 1, y + 8 + (salt % 3), x + 6, y + 3);
  ctx.stroke();
  // a lopsided ear
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 8);
  ctx.quadraticCurveTo(x - 16, y - 18, x - 6, y - 12);
  ctx.stroke();
}

function doodleLayer(ctx: CanvasRenderingContext2D, color: string, width: number) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

/** Pale marks sitting in the yellow margin, and a few on the lower photo. */
function drawDoodles(ctx: CanvasRenderingContext2D, w: number, h: number, split: number) {
  doodleLayer(ctx, PALE, 2.1);
  squiggle(ctx, 36, 78, 120, 10, 1.2);
  squiggle(ctx, w - 168, 54, 110, 8, 2.4);
  blobCreature(ctx, 78, 168, 2);
  blobCreature(ctx, w - 86, 150, 5);
  // tiny spiral
  ctx.beginPath();
  ctx.moveTo(w - 54, split - 70);
  for (let i = 1; i <= 16; i++) {
    const a = i * 0.55;
    const r = 2 + i * 1.15;
    ctx.lineTo(w - 54 + Math.cos(a) * r, split - 70 + Math.sin(a) * r * 0.8);
  }
  ctx.stroke();
  // a loose star, not a regular one
  const sx = 54;
  const sy = split - 86;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 12);
  ctx.lineTo(sx + 3, sy - 3);
  ctx.lineTo(sx + 13, sy - 1);
  ctx.lineTo(sx + 4, sy + 5);
  ctx.lineTo(sx + 7, sy + 15);
  ctx.lineTo(sx - 1, sy + 7);
  ctx.lineTo(sx - 11, sy + 11);
  ctx.lineTo(sx - 5, sy + 2);
  ctx.lineTo(sx - 12, sy - 4);
  ctx.lineTo(sx - 2, sy - 3);
  ctx.closePath();
  ctx.stroke();
  // worm in the left margin, clear of the star
  squiggle(ctx, 22, 248, 58, 11, 0.4);
  ctx.restore();

  // pale marks on the lower photo, kept thin so the halftone still leads
  doodleLayer(ctx, "rgba(255,253,246,0.92)", 2);
  squiggle(ctx, 28, split + 64, 86, 9, 3.1);
  blobCreature(ctx, w - 64, h - 78, 4);
  squiggle(ctx, 36, h - 70, 110, 11, 1.7);
  ctx.restore();
}

function drawPhrase(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.06);
  const s = 3.45;
  const line1 = "Distorted";
  const line2 = "memory";
  const widthOf = (word: string) => {
    let w = 0;
    for (let i = 0; i < word.length; i++) {
      const g = GLYPH[word[i]!];
      if (g) w += g.w * s * (0.92 + (i % 3) * 0.03);
    }
    return w;
  };
  const w1 = widthOf(line1);
  const w2 = widthOf(line2);
  drawScrawl(ctx, line1, -w1 / 2, -34, s);
  drawScrawl(ctx, line2, -w2 / 2 + 10, 28, s);
  ctx.beginPath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.moveTo(-w2 / 2, 78);
  ctx.quadraticCurveTo(0, 86, w2 / 2 + 6, 74);
  ctx.stroke();
  ctx.restore();
}

export async function renderTrendCollage(photoSrc: string): Promise<string> {
  const img = await loadImg(photoSrc);
  if (!img) return photoSrc;
  const w = 900;
  const h = 1400;
  const split = 700;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return photoSrc;

  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, 0, w, h);

  const top = coverCanvas(img, w, split);
  const bot = coverCanvas(img, w, h - split);

  const tcx = w / 2;
  const tcy = 348;
  const outer = starPath(tcx, tcy, 13, 268, 168, 2);
  const inner = starPath(tcx, tcy, 13, 228, 142, 2);
  ctx.fillStyle = INK;
  ctx.fill(outer);
  ctx.save();
  ctx.clip(inner);
  ctx.fillStyle = PAPER;
  ctx.fillRect(tcx - 260, tcy - 250, 520, 500);
  halftone(ctx, top, tcx - 250, tcy - 230, 500, 460, 8);
  ctx.restore();

  // bottom panel: the halftone print, then a yellow star with the scrawl
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, split, w, h - split);
  ctx.clip();
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, split, w, h - split);
  halftone(ctx, bot, 0, split, w, h - split, 8);
  ctx.restore();

  const bcx = w / 2 + 8;
  const bcy = split + 230;
  const badge = starPath(bcx, bcy, 12, 248, 156, 5);
  ctx.fillStyle = YELLOW;
  ctx.fill(badge);
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.stroke(badge);
  ctx.restore();
  drawPhrase(ctx, bcx - 4, bcy + 6);

  drawDoodles(ctx, w, h, split);

  // a slightly crooked cut between the two panels
  ctx.beginPath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.moveTo(0, split + 2);
  ctx.quadraticCurveTo(w * 0.35, split - 6, w * 0.62, split + 4);
  ctx.quadraticCurveTo(w * 0.82, split + 10, w, split - 1);
  ctx.stroke();

  return c.toDataURL("image/jpeg", 0.86);
}

export async function renderPoseShot(photoSrc: string, animalId: string): Promise<string> {
  const img = await loadImg(photoSrc);
  if (!img) return photoSrc;
  const w = 1080;
  const h = 1440;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return photoSrc;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);

  const vw = w * 0.86;
  const vh = h * 0.92;
  const ox = (w - vw) / 2;
  const oy = h * 0.5 - vh / 2;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(vw / POSE_VIEWBOX.w, vh / POSE_VIEWBOX.h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 8;
  for (const d of posePathsFor(animalId)) ctx.stroke(new Path2D(d));
  ctx.strokeStyle = "#1d1b20";
  ctx.lineWidth = 2.8;
  for (const d of posePathsFor(animalId)) ctx.stroke(new Path2D(d));
  ctx.restore();
  return c.toDataURL("image/jpeg", 0.88);
}
