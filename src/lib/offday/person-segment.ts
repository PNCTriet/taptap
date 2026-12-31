/**
 * Cuts the people out of a photo, on the phone, with MediaPipe's selfie segmenter
 * (first used on Nhi's filter branch). The library and model come from their CDNs;
 * the photo itself never leaves the phone. Returns null when it cannot run or
 * finds nobody, and callers then show the whole photo.
 */
import { loadPicture, makeCanvas, type Picture } from "./canvas-kit";

const VERSION = "1.5.0";
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
const TIMEOUT_MS = 15_000;

type Segmenter = import("@mediapipe/tasks-vision").ImageSegmenter;
let segmenter: Promise<Segmenter | null> | null = null;

function getSegmenter(): Promise<Segmenter | null> {
  segmenter ??= (async () => {
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const files = await vision.FilesetResolver.forVisionTasks(WASM);
      return await vision.ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
        runningMode: "IMAGE",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    } catch {
      segmenter = null;
      return null;
    }
  })();
  return segmenter;
}

/** Same-size transparent cut-out, plus the box the people fill (0..1). */
export type PersonCut = Picture & { box: { x: number; y: number; w: number; h: number } };

/** Clears specks: any patch smaller than a tenth of the biggest one. */
function dropSpecks(data: Uint8ClampedArray, w: number, h: number) {
  const label = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (label[start] !== -1 || data[start * 4 + 3]! < 40) continue;
    const id = sizes.push(0) - 1;
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      sizes[id]!++;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || label[j] !== -1 || data[j * 4 + 3]! < 40) continue;
        label[j] = id;
        stack.push(j);
      }
    }
  }
  const least = Math.max(0, ...sizes) / 10;
  for (let i = 0; i < w * h; i++) if (label[i] === -1 || sizes[label[i]!]! < least) data[i * 4 + 3] = 0;
}

async function cut(src: string): Promise<PersonCut | null> {
  const [seg, img] = await Promise.all([getSegmenter(), loadPicture(src)]);
  if (!seg || !img) return null;
  const w = Math.min(720, img.w);
  const h = Math.round((w * img.h) / img.w);
  const made = makeCanvas(w, h);
  if (!made) return null;
  made.ctx.drawImage(img.el, 0, 0, w, h);
  const result = seg.segment(made.canvas);
  const mask = result.confidenceMasks?.[0]?.getAsFloat32Array();
  if (!mask) {
    result.close();
    return null;
  }
  const data = made.ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) {
    const p = mask[i] ?? 0;
    const a = p <= 0.35 ? 0 : p >= 0.65 ? 1 : (p - 0.35) / 0.3;
    data.data[i * 4 + 3] = Math.round(a * 255);
  }
  result.close();
  dropSpecks(data.data, w, h);
  const cols = new Uint32Array(w);
  const rows = new Uint32Array(h);
  let people = 0;
  for (let i = 0; i < w * h; i++) {
    if (data.data[i * 4 + 3]! < 128) continue;
    people++;
    cols[i % w]!++;
    rows[Math.floor(i / w)]!++;
  }
  const share = people / (w * h);
  if (share < 0.05 || share > 0.96) return null;
  made.ctx.putImageData(data, 0, 0);
  const span = (counts: Uint32Array, min: number) => {
    let a = 0;
    let b = counts.length - 1;
    while (a < b && counts[a]! < min) a++;
    while (b > a && counts[b]! < min) b--;
    return [a, b + 1] as const;
  };
  const [x0, x1] = span(cols, h * 0.01);
  const [y0, y1] = span(rows, w * 0.01);
  return { el: made.canvas, w, h, box: { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h } };
}

export async function cutPerson(src: string): Promise<PersonCut | null> {
  try {
    return await Promise.race([cut(src), new Promise<null>((resolve) => window.setTimeout(() => resolve(null), TIMEOUT_MS))]);
  } catch {
    return null;
  }
}

/** The cut-out trimmed to its people, with a white sticker edge. */
export function stickerCut(person: PersonCut, edge = 10): Picture | null {
  const { box } = person;
  const sx = box.x * person.w;
  const sy = box.y * person.h;
  const sw = box.w * person.w;
  const sh = box.h * person.h;
  const w = sw + edge * 2;
  const h = sh + edge * 2;
  const white = makeCanvas(w, h);
  const out = makeCanvas(w, h);
  if (!white || !out) return null;
  white.ctx.drawImage(person.el, sx, sy, sw, sh, edge, edge, sw, sh);
  white.ctx.globalCompositeOperation = "source-in";
  white.ctx.fillStyle = "#fff";
  white.ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    out.ctx.drawImage(white.canvas, Math.cos(a) * edge, Math.sin(a) * edge);
  }
  out.ctx.drawImage(person.el, sx, sy, sw, sh, edge, edge, sw, sh);
  return { el: out.canvas, w, h };
}
