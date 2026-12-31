/**
 * Drawings that belong to the place, laid over the photo:
 *  - paintSpecial: one scene for each hidden spot, in 1080x1350 template units
 *  - nightScene: the zoo after closing time, for the rare film
 * Faces sit in the middle, so everything keeps to the edges.
 */
import type { AnimalArt } from "./animal-art";
import { makeCanvas, type Picture } from "./canvas-kit";

type Ctx = CanvasRenderingContext2D;
/** Shapes are about 100 units wide around their middle. */
const SHAPES = {
  feather: ["M-44 22C-38-14 4-38 46-34C38 6-2 32-44 22Z", "M-58 34L22-18M-14 10L-8-12M2 0L10-20"],
  petal: ["M0-8C-20-30-14-48 0-48C14-48 20-30 0-8Z", ""],
  leaf: ["M0 52C-34 22-32-24 0-52C32-24 34 22 0 52Z", "M0 66L0-32M0 22L-15 6M0 22L15 6M0-2L-13-16M0-2L13-16"],
  banana: ["M-32-42C-50 10-6 54 42 38C50 34 50 24 42 20C16 14-4-4-12-40C-14-50-30-52-32-42Z", "M-26-26C-28 10 4 34 34 30"],
  pad: ["M0 0L46-10C54 14 28 26 0 26C-30 26-52 14-50 0C-48-16-22-24 0-24C14-24 28-22 36-18Z", "M-24 0L-8 2M-14-12L-4-6"],
  paw: ["M0-4C16-4 28 12 24 26C20 38 8 30 0 30C-8 30-20 38-24 26C-28 12-16-4 0-4Z", ""],
  toe: ["M0-9C7-9 9 0 7 6C5 11-5 11-7 6C-9 0-7-9 0-9Z", ""],
  crown: ["M-44 26L-50-24L-22-2L0-36L22-2L50-24L44 26Z", "M-40 12L40 12"],
  fly: ["M0-6C-14-44-56-34-44-10C-40 0-16 2 0-2C16 2 40 0 44-10C56-34 14-44 0-6ZM0-10C10-10 12 4 11 16C10 34 5 44 0 44C-5 44-10 34-11 16C-12 4-10-10 0-10Z", "M-9 12L9 12M-8 25L8 25"],
} as const;

type Look = { fill?: string; ink?: string; line?: number };
function draw(ctx: Ctx, name: keyof typeof SHAPES, x: number, y: number, size: number, deg = 0, { fill = "#fff", ink = "#000", line = 6 }: Look = {}) {
  const [body, detail] = SHAPES[name];
  const k = size / 100;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.scale(k, k);
  ctx.lineWidth = line / k;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = ink;
  ctx.fillStyle = fill;
  const shape = new Path2D(body);
  ctx.fill(shape);
  ctx.stroke(shape);
  if (detail) ctx.stroke(new Path2D(detail));
  ctx.restore();
}

/** Back to 0 every 3 seconds, like the animals on the other templates. */
const sway = (t: number, by: number, at = 0) => Math.sin((t * Math.PI * 2) / 3 + at) * by;

/** `x`, `y`: middle of the feet. `wide` squeezes it, for wings. */
function put(ctx: Ctx, pic: Picture, x: number, y: number, h: number, deg = 0, flip = false, wide = 1) {
  const w = (h * pic.w) / pic.h;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.scale((flip ? -1 : 1) * wide, 1);
  ctx.drawImage(pic.el, -w / 2, -h, w, h);
  ctx.restore();
}

function flower(ctx: Ctx, x: number, y: number, size: number, deg: number, stem = 0) {
  if (stem) {
    ctx.save();
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 14, y + stem / 2, x, y + stem);
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 5; i++) draw(ctx, "petal", x, y, size, deg + i * 72, { line: 5 });
  ctx.beginPath();
  ctx.arc(x, y, size * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = "#000";
  ctx.fill();
}

function paw(ctx: Ctx, x: number, y: number, size: number, deg: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((deg * Math.PI) / 180);
  draw(ctx, "paw", 0, 0, size, 0, { line: 5 });
  for (const [tx, ty, turn] of [[-0.3, -0.1, -30], [-0.11, -0.27, -10], [0.11, -0.27, 10], [0.3, -0.1, 30]] as const) draw(ctx, "toe", tx * size, ty * size, size * 0.95, turn, { line: 5 });
  ctx.restore();
}

function ripple(ctx: Ctx, x: number, y: number, w: number) {
  ctx.save();
  ctx.lineCap = "round";
  for (const [color, line] of [["#fff", 20], ["#000", 7]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w / 4, y - 16, x, y);
    ctx.quadraticCurveTo(x + w / 4, y + 16, x + w / 2, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** The photo spans 34..1046 by 34..1186; drawings may stand on its lower edge and lean out of it. */
export function paintSpecial(ctx: Ctx, art: AnimalArt, t = 0) {
  const animal = (x: number, y: number, h: number, deg = 0, flip = false, wide = 1) => put(ctx, art, x, y, h, deg, flip, wide);
  switch (art.id) {
    case "mimi":
      draw(ctx, "crown", 160, 128, 150, -10 + sway(t, 3));
      [[110, 1080, 24], [214, 1118, 38], [306, 1060, 30], [410, 1104, 44], [506, 1050, 34]].forEach(([x, y, d], i) => paw(ctx, x!, y!, 78, d! + sway(t, 3, i)));
      animal(836, 1204, 460, sway(t, 1.6));
      break;
    case "honghac":
      draw(ctx, "feather", 140, 190, 130, 14 + sway(t, 8));
      draw(ctx, "feather", 930, 130, 110, 70 + sway(t, 8, 1));
      draw(ctx, "feather", 90, 620, 96, -30 + sway(t, 8, 2));
      ripple(ctx, 330, 1150, 200);
      ripple(ctx, 560, 1120, 150);
      animal(850, 1196, 520, sway(t, 1.4));
      animal(170, 1196, 350, sway(t, 1.8, 1), true);
      ripple(ctx, 720, 1166, 170);
      break;
    case "vuonbuom": {
      const flap = (i: number) => 0.78 + 0.22 * Math.cos((t * Math.PI * 2) / 1.5 + i * 1.7);
      [[60, 210], [180, 150], [310, 190], [770, 170], [905, 215], [1010, 160]].forEach(([x, up], i) => flower(ctx, x!, 1190 - up!, 110, i * 23 + sway(t, 5, i), up! - 10));
      [[170, 260, 190, -18], [910, 240, 230, 16], [90, 560, 120, 22], [985, 590, 130, -14], [520, 150, 110, 8], [180, 860, 150, -10], [905, 890, 170, 12]].forEach(([x, y, h, d], i) => animal(x!, y! + sway(t, 8, i), h!, d!, false, flap(i)));
      break;
    }
    case "tuongech":
      draw(ctx, "fly", 180, 220, 120, 24 + sway(t, 14));
      draw(ctx, "fly", 890, 170, 100, -20 + sway(t, 14, 2));
      draw(ctx, "fly", 975, 470, 80, 14 + sway(t, 14, 4));
      ripple(ctx, 505, 1010, 170);
      draw(ctx, "pad", 226, 1070, 360, sway(t, 1));
      draw(ctx, "pad", 806, 1050, 450, sway(t, 1, 2));
      ripple(ctx, 500, 1130, 210);
      animal(800, 1080, 400, sway(t, 1, 2));
      animal(222, 1086, 230, sway(t, 1), true);
      break;
    case "tuongkhi":
      [[60, 70, 150], [170, 60, 172], [285, 46, 190], [800, 46, 170], [915, 62, 190], [1022, 76, 210]].forEach(([x, y, d], i) => draw(ctx, "leaf", x!, y!, 160, d! + sway(t, 4, i)));
      draw(ctx, "banana", 130, 430, 170, 20 + sway(t, 10));
      draw(ctx, "banana", 965, 400, 150, -50 + sway(t, 10, 2));
      draw(ctx, "banana", 110, 800, 140, 70 + sway(t, 10, 4));
      animal(810, 1204, 470, sway(t, 2));
      draw(ctx, "banana", 500, 1110, 190, -20);
      break;
    default:
      // The giraffe statue: too tall for the picture.
      [[70, 90, 130], [190, 66, 165], [310, 50, 185], [66, 230, 100]].forEach(([x, y, d], i) => draw(ctx, "leaf", x!, y!, 170, d! + sway(t, 4, i)));
      ctx.save();
      ctx.beginPath();
      ctx.rect(34, 0, 1046, 1186);
      ctx.clip();
      animal(1040, 1700, 1120, sway(t, 0.8));
      ctx.restore();
      draw(ctx, "leaf", 150, 1090, 190, 62);
      draw(ctx, "leaf", 90, 1000, 170, 20);
  }
}

/** Where the dark starts to fill the frame, in 1080 x 1440 units. */
const STARS = [[90, 210, 13], [210, 92, 20], [352, 176, 10], [500, 74, 15], [640, 150, 9], [742, 66, 13], [66, 420, 10], [1012, 400, 15], [960, 560, 9], [40, 610, 14]] as const;

/** The overlay is painted once for each size and animal, then laid over every frame. */
export function nightScene(w: number, h: number, art: AnimalArt | null, friends: (AnimalArt | null)[] = []): HTMLCanvasElement | null {
  const made = makeCanvas(w, h);
  if (!made) return null;
  const { ctx, canvas } = made;
  const k = w / 1080;
  const tall = h / k;
  ctx.scale(k, k);
  const sky = ctx.createLinearGradient(0, 0, 0, tall * 0.42);
  sky.addColorStop(0, "rgba(4,6,20,.78)");
  sky.addColorStop(1, "rgba(4,6,20,0)");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1080, tall * 0.42);
  // Moon, with its light.
  const glow = ctx.createRadialGradient(886, 186, 40, 886, 186, 300);
  glow.addColorStop(0, "rgba(255,255,240,.5)");
  glow.addColorStop(1, "rgba(255,255,240,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(560, 0, 520, 500);
  ctx.fillStyle = "#fffef4";
  ctx.beginPath();
  ctx.arc(886, 186, 96, 0.62, Math.PI * 2 - 1.5);
  ctx.quadraticCurveTo(862, 178, 886 + 96 * Math.cos(0.62), 186 + 96 * Math.sin(0.62));
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineCap = "round";
  ctx.lineWidth = 5;
  for (const [x, y, r] of STARS) {
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r * 1.3);
    ctx.lineTo(x, y + r * 1.3);
    ctx.stroke();
  }
  // Friends look over the hill, the animal of this stop stands on it.
  const ground = tall - 150;
  const [one, two] = friends;
  if (one) put(ctx, one.night, 560, ground + 80, 230, -4);
  if (two) put(ctx, two.night, 770, ground + 84, 200, 5, true);
  ctx.fillStyle = "#0c0c0f";
  ctx.beginPath();
  ctx.moveTo(-10, tall + 10);
  ctx.lineTo(-10, ground + 6);
  ctx.bezierCurveTo(180, ground - 40, 330, ground + 10, 520, ground + 30);
  ctx.bezierCurveTo(720, ground + 50, 900, ground - 10, 1090, ground - 26);
  ctx.lineTo(1090, tall + 10);
  ctx.fill();
  ctx.strokeStyle = "#0c0c0f";
  ctx.lineWidth = 9;
  for (let x = 6; x < 1080; x += 27) {
    const y = ground + 14 + Math.sin(x / 150) * 14;
    ctx.beginPath();
    ctx.moveTo(x, y + 30);
    ctx.quadraticCurveTo(x + 2, y, x + ((x * 7) % 23) - 11, y - 24 - ((x * 13) % 30));
    ctx.stroke();
  }
  if (art) {
    const size = Math.min(430, (420 * art.night.h) / art.night.w);
    put(ctx, art.night, 230, tall - 46, size, 0);
  }
  // Someone else is awake.
  for (const [x, y, r] of [[944, ground - 112, 17], [1024, ground - 262, 12]] as const)
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#fffef4";
      ctx.beginPath();
      ctx.ellipse(x + side * r * 1.35, y, r, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0c0c0f";
      ctx.beginPath();
      ctx.ellipse(x + side * r * 1.35, y, r * 0.28, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  return canvas;
}
