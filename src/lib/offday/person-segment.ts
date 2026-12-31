/**
 * Cuts the people out of a photo, on the phone, with MediaPipe's multiclass selfie
 * model. It knows hair, skin and clothes, so a photo of only an animal has nobody
 * in it (the small selfie model cut the animals out as people). The library and the
 * 16 MB model come from their CDNs, the model once per phone; the photo itself never
 * leaves the phone. Returns null when it cannot run in time or finds nobody, and
 * callers then show the whole photo.
 */
import { loadPicture, makeCanvas, type Picture } from "./canvas-kit";

const VERSION = "1.5.0";
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite";
const MODEL_CACHE = "taptap_offday_model_v1";
const TIMEOUT_MS = 15_000;
/** The model's classes. The rest are body skin, clothes, and shoes, hats and bags. */
const BACKGROUND = 0;
const HAIR = 1;
const FACE = 3;

type Segmenter = import("@mediapipe/tasks-vision").ImageSegmenter;
let segmenter: Promise<Segmenter | null> | null = null;

/** The CDN only lets browsers keep the model for an hour, shorter than a visit, so the phone keeps its own copy. */
async function loadModel(): Promise<Uint8Array> {
  // No Cache API outside https: the model then loads from the browser's own cache.
  const cache = typeof caches === "undefined" ? null : await caches.open(MODEL_CACHE).catch(() => null);
  const kept = await cache?.match(MODEL);
  if (kept) return new Uint8Array(await kept.arrayBuffer());
  const res = await fetch(MODEL);
  if (!res.ok) throw new Error("MODEL");
  await cache?.put(MODEL, res.clone()).catch(() => undefined);
  return new Uint8Array(await res.arrayBuffer());
}

function getSegmenter(): Promise<Segmenter | null> {
  segmenter ??= (async () => {
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const [files, model] = await Promise.all([vision.FilesetResolver.forVisionTasks(WASM), loadModel()]);
      return await vision.ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetBuffer: model, delegate: "CPU" },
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

/** Starts the download early, while the visitor is still framing a photo. */
export function warmPersonCut(): void {
  void getSegmenter();
}

/** Same-size transparent cut-out, the box the people fill (0..1), and whether a face shows. */
export type PersonCut = Picture & { box: { x: number; y: number; w: number; h: number }; face: boolean };

/**
 * Clears patches that are not the visitor: specks smaller than a tenth of the biggest
 * patch, and passers-by the photo cuts off, which touch its edge and show no head.
 */
export function dropStrays(data: Uint8ClampedArray, w: number, h: number, isHead: (i: number) => boolean) {
  const label = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  const heads: number[] = [];
  const edges: boolean[] = [];
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (label[start] !== -1 || data[start * 4 + 3]! < 40) continue;
    const id = sizes.push(0) - 1;
    heads.push(0);
    edges.push(false);
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      sizes[id]!++;
      const x = i % w;
      if (isHead(i)) heads[id]!++;
      if (x === 0 || x === w - 1 || i < w) edges[id] = true;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || label[j] !== -1 || data[j * 4 + 3]! < 40) continue;
        label[j] = id;
        stack.push(j);
      }
    }
  }
  const least = Math.max(0, ...sizes) / 10;
  const headed = heads.map((n, id) => n > sizes[id]! * 0.01);
  const someHead = headed.some((yes, id) => yes && sizes[id]! >= least);
  const keep = sizes.map((size, id) => size >= least && !(someHead && edges[id] && !headed[id]));
  for (let i = 0; i < w * h; i++) if (label[i] === -1 || !keep[label[i]!]) data[i * 4 + 3] = 0;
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
  const masks = result.confidenceMasks?.map((m) => m.getAsFloat32Array());
  const mask = masks?.[BACKGROUND];
  if (!masks || !mask) {
    result.close();
    return null;
  }
  const data = made.ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) {
    const p = 1 - (mask[i] ?? 1);
    const a = p <= 0.35 ? 0 : p >= 0.65 ? 1 : (p - 0.35) / 0.3;
    data.data[i * 4 + 3] = Math.round(a * 255);
  }
  dropStrays(data.data, w, h, (i) => (masks[HAIR]?.[i] ?? 0) + (masks[FACE]?.[i] ?? 0) > 0.5);
  const cols = new Uint32Array(w);
  const rows = new Uint32Array(h);
  let people = 0;
  let face = 0;
  for (let i = 0; i < w * h; i++) {
    if (data.data[i * 4 + 3]! < 128) continue;
    people++;
    if ((masks[FACE]?.[i] ?? 0) > 0.5) face++;
    cols[i % w]!++;
    rows[Math.floor(i / w)]!++;
  }
  result.close();
  const share = people / (w * h);
  if (share < 0.02 || share > 0.96) return null;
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
  return { el: made.canvas, w, h, face: face > people * 0.01, box: { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h } };
}

export async function cutPerson(src: string, timeoutMs = TIMEOUT_MS): Promise<PersonCut | null> {
  try {
    return await Promise.race([cut(src), new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs))]);
  } catch {
    return null;
  }
}

/** The cut-out trimmed to its people, with a thick white sticker edge that hides a rough cut. */
export function stickerCut(person: PersonCut): Picture | null {
  const { box } = person;
  const sx = box.x * person.w;
  const sy = box.y * person.h;
  const sw = box.w * person.w;
  const sh = box.h * person.h;
  const edge = Math.round(Math.max(sw, sh) * 0.035);
  const w = sw + edge * 2;
  const h = sh + edge * 2;
  const white = makeCanvas(w, h);
  const out = makeCanvas(w, h);
  if (!white || !out) return null;
  white.ctx.drawImage(person.el, sx, sy, sw, sh, edge, edge, sw, sh);
  white.ctx.globalCompositeOperation = "source-in";
  white.ctx.fillStyle = "#fff";
  white.ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    out.ctx.drawImage(white.canvas, Math.cos(a) * edge, Math.sin(a) * edge);
  }
  out.ctx.drawImage(person.el, sx, sy, sw, sh, edge, edge, sw, sh);
  return { el: out.canvas, w, h };
}
