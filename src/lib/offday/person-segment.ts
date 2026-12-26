"use client";

/**
 * Client-side person segmentation using MediaPipe ImageSegmenter (selfie_segmenter).
 * Produces:
 *  1. `cutoutUrl` : transparent PNG data URL of ONLY the detected person(s),
 *                   drawn on top of animated flowers so they appear behind the person.
 *  2. `maskGrid`  : compact 12×16 occupancy map (0..1) so flower anchors avoid faces/bodies.
 *
 * Fails gracefully (returns `null`) if WebGL/WASM or CDN model download is unavailable.
 */

export interface PersonMaskResult {
  cutoutUrl: string;
  /** Row-major 12×16 grid of person coverage (0 = background, 1 = person) */
  maskGrid: Float32Array;
  cols: number;
  rows: number;
  /** Share of image pixels detected as person (0..1) */
  coverage: number;
}

const GRID_COLS = 12;
const GRID_ROWS = 16;

let segmenterPromise: Promise<import("@mediapipe/tasks-vision").ImageSegmenter | null> | null = null;

async function getSegmenter(): Promise<import("@mediapipe/tasks-vision").ImageSegmenter | null> {
  if (typeof window === "undefined") return null;
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
        return await vision.ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite",
            delegate: "CPU",
          },
          runningMode: "IMAGE",
          outputCategoryMask: true,
          outputConfidenceMasks: true,
        });
      } catch (err) {
        console.warn("[OffDay] Person segmentation unavailable, using safe fallback:", err);
        segmenterPromise = null;
        return null;
      }
    })();
  }
  return segmenterPromise;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Segment the person(s) out of a portrait photo data URL.
 * Works best on 3:4 portrait photos (~720×960).
 */
export async function segmentPerson(photoSrc: string): Promise<PersonMaskResult | null> {
  const [segmenter, img] = await Promise.all([getSegmenter(), loadImg(photoSrc)]);
  if (!segmenter || !img) return null;

  try {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;

    // Work at a fast, crisp 3:4 size for smooth alpha edges without lagging mobile.
    const w = Math.min(720, iw);
    const h = Math.round((w * 4) / 3);
    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = w;
    srcCanvas.height = h;
    const sctx = srcCanvas.getContext("2d");
    if (!sctx) return null;

    // Match cover-fit draw used by PhotoStudio / renderNhiFilter
    const scale = Math.max(w / iw, h / ih);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (iw - sw) / 2;
    const sy = (ih - sh) * 0.35;
    sctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

    const result = segmenter.segment(srcCanvas);
    const confMasks = result.confidenceMasks;
    const catMask = result.categoryMask;

    // Build soft alpha mask (prefer confidenceMask for smooth hair/edge feathering)
    const outCanvas = document.createElement("canvas");
    outCanvas.width = w;
    outCanvas.height = h;
    const octx = outCanvas.getContext("2d");
    if (!octx) {
      result.close();
      return null;
    }

    const srcData = sctx.getImageData(0, 0, w, h);
    const outData = octx.createImageData(w, h);
    const maskGrid = new Float32Array(GRID_COLS * GRID_ROWS);
    const gridCounts = new Float32Array(GRID_COLS * GRID_ROWS);

    const confArr = confMasks && confMasks.length > 0 ? confMasks[0]!.getAsFloat32Array() : null;
    const catArr = catMask ? catMask.getAsUint8Array() : null;
    // In selfie_segmenter, category 0 = background, >0 = person (or confidence float 0..1)
    let personPixels = 0;

    for (let y = 0; y < h; y++) {
      const gy = Math.min(GRID_ROWS - 1, Math.floor((y / h) * GRID_ROWS));
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        let prob = 0;
        if (confArr) {
          prob = confArr[idx] ?? 0;
        } else if (catArr) {
          prob = (catArr[idx] ?? 0) > 0 ? 1 : 0;
        }

        // Clean soft ramp: reject background noise < 0.35, crisp foreground > 0.65
        const alpha = prob <= 0.35 ? 0 : prob >= 0.65 ? 1 : (prob - 0.35) / 0.3;
        if (alpha > 0.5) personPixels++;

        const p = idx * 4;
        outData.data[p] = srcData.data[p]!;
        outData.data[p + 1] = srcData.data[p + 1]!;
        outData.data[p + 2] = srcData.data[p + 2]!;
        outData.data[p + 3] = Math.round(alpha * 255);

        const gx = Math.min(GRID_COLS - 1, Math.floor((x / w) * GRID_COLS));
        const gIdx = gy * GRID_COLS + gx;
        maskGrid[gIdx] = (maskGrid[gIdx] ?? 0) + alpha;
        gridCounts[gIdx] = (gridCounts[gIdx] ?? 0) + 1;
      }
    }

    octx.putImageData(outData, 0, 0);
    result.close();

    for (let i = 0; i < maskGrid.length; i++) {
      maskGrid[i] = gridCounts[i] ? (maskGrid[i] ?? 0) / gridCounts[i]! : 0;
    }

    const coverage = personPixels / (w * h);
    if (coverage < 0.02 || coverage > 0.96) {
      // Nothing clearly segmented (or entire frame is a close-up): skip cutout cleanly.
      return null;
    }

    return {
      cutoutUrl: outCanvas.toDataURL("image/png"),
      maskGrid,
      cols: GRID_COLS,
      rows: GRID_ROWS,
      coverage,
    };
  } catch (err) {
    console.warn("[OffDay] segmentPerson failed:", err);
    return null;
  }
}

/** Check if normalized point (nx, ny in 0..1) sits on top of the detected person. */
export function isOnPerson(mask: PersonMaskResult | null, nx: number, ny: number, threshold = 0.28): boolean {
  if (!mask) return false;
  const gx = Math.max(0, Math.min(mask.cols - 1, Math.floor(nx * mask.cols)));
  const gy = Math.max(0, Math.min(mask.rows - 1, Math.floor(ny * mask.rows)));
  return (mask.maskGrid[gy * mask.cols + gx] ?? 0) >= threshold;
}
