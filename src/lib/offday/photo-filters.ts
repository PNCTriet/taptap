export type PhotoFilterId =
  | "original"
  | "daylight"
  | "picnic"
  | "safari"
  | "breeze"
  | "clean"
  | "seoul"
  | "matcha"
  | "golden"
  | "teal"
  | "neon"
  | "dazz"
  | "ccd"
  | "kodak"
  | "fuji"
  | "paris"
  | "mono";

export interface PhotoFilterSpec {
  id: PhotoFilterId;
  label: string;
  tag: string;
  /** GPU-accelerated CSS filter for 60fps live camera viewfinder */
  previewCss: string;
  /** Midtone/shadow brightness lift (>1 = brighter outdoor look, 1 = neutral) */
  gamma?: number;
  /** S-curve contrast (0 = flat, 0.25 = punchy) */
  contrast: number;
  /** Black point lift (0..32) for matte film look */
  blackLift: number;
  /** White point ceiling (235..255) */
  whiteClip: number;
  /** Saturation multiplier (0 = B&W, 1 = normal, 1.25 = vibrant) */
  saturation: number;
  /** Warmth shift (-30 cool .. +30 warm) */
  warmth: number;
  /** Green/magenta tint (-20 magenta .. +20 green) */
  tint: number;
  /** Split-tone shadows [r, g, b, strength 0..1] */
  shadowTone?: [number, number, number, number];
  /** Split-tone highlights [r, g, b, strength 0..1] */
  highlightTone?: [number, number, number, number];
  /** Edge vignette strength (0..0.6) */
  vignette: number;
  /** Film grain intensity (0..28) */
  grain: number;
  /** Optional warm/cool light leak */
  leak?: "warm-left" | "warm-corner" | "cool-edge";
}

export const PHOTO_FILTERS: readonly PhotoFilterSpec[] = [
  {
    id: "original",
    label: "Gốc",
    tag: "RAW",
    previewCss: "none",
    contrast: 0,
    blackLift: 0,
    whiteClip: 255,
    saturation: 1,
    warmth: 0,
    tint: 0,
    vignette: 0,
    grain: 0,
  },
  {
    id: "daylight",
    label: "Nắng Trưa",
    tag: "SUNNY",
    previewCss: "brightness(1.12) contrast(1.06) saturate(1.18)",
    gamma: 1.24,
    contrast: 0.12,
    blackLift: 10,
    whiteClip: 255,
    saturation: 1.18,
    warmth: 6,
    tint: 2,
    highlightTone: [255, 250, 236, 0.16],
    vignette: 0,
    grain: 0,
  },
  {
    id: "picnic",
    label: "Picnic",
    tag: "FRESH",
    previewCss: "brightness(1.14) contrast(1.04) saturate(1.2) sepia(0.06)",
    gamma: 1.28,
    contrast: 0.1,
    blackLift: 14,
    whiteClip: 255,
    saturation: 1.2,
    warmth: 10,
    tint: 0,
    shadowTone: [44, 66, 54, 0.12],
    highlightTone: [255, 242, 224, 0.2],
    vignette: 0,
    grain: 0,
  },
  {
    id: "safari",
    label: "Safari",
    tag: "ZOO",
    previewCss: "brightness(1.09) contrast(1.1) saturate(1.22) sepia(0.1)",
    gamma: 1.18,
    contrast: 0.16,
    blackLift: 8,
    whiteClip: 255,
    saturation: 1.22,
    warmth: 12,
    tint: 6,
    shadowTone: [28, 62, 42, 0.16],
    highlightTone: [255, 236, 198, 0.2],
    vignette: 0.06,
    grain: 0,
  },
  {
    id: "breeze",
    label: "Breeze",
    tag: "AIRY",
    previewCss: "brightness(1.15) contrast(0.98) saturate(1.06) hue-rotate(4deg)",
    gamma: 1.3,
    contrast: 0.06,
    blackLift: 16,
    whiteClip: 255,
    saturation: 1.06,
    warmth: -4,
    tint: 8,
    shadowTone: [36, 78, 82, 0.14],
    highlightTone: [246, 252, 255, 0.22],
    vignette: 0,
    grain: 0,
  },
  {
    id: "clean",
    label: "IG Clean",
    tag: "CLEAN",
    previewCss: "contrast(1.08) saturate(1.12) brightness(1.07)",
    contrast: 0.14,
    blackLift: 6,
    whiteClip: 255,
    saturation: 1.12,
    warmth: 2,
    tint: 0,
    highlightTone: [255, 252, 246, 0.14],
    vignette: 0,
    grain: 0,
  },
  {
    id: "daylight",
    label: "Nắng Trưa",
    tag: "SUNNY",
    previewCss: "brightness(1.12) contrast(1.06) saturate(1.18)",
    gamma: 1.24,
    contrast: 0.12,
    blackLift: 10,
    whiteClip: 255,
    saturation: 1.18,
    warmth: 6,
    tint: 2,
    highlightTone: [255, 250, 236, 0.16],
    vignette: 0,
    grain: 0,
  },
  {
    id: "picnic",
    label: "Picnic",
    tag: "FRESH",
    previewCss: "brightness(1.14) contrast(1.04) saturate(1.2) sepia(0.06)",
    gamma: 1.28,
    contrast: 0.1,
    blackLift: 14,
    whiteClip: 255,
    saturation: 1.2,
    warmth: 10,
    tint: 0,
    shadowTone: [44, 66, 54, 0.12],
    highlightTone: [255, 242, 224, 0.2],
    vignette: 0,
    grain: 0,
  },
  {
    id: "safari",
    label: "Safari",
    tag: "ZOO",
    previewCss: "brightness(1.09) contrast(1.1) saturate(1.22) sepia(0.1)",
    gamma: 1.18,
    contrast: 0.16,
    blackLift: 8,
    whiteClip: 255,
    saturation: 1.22,
    warmth: 12,
    tint: 6,
    shadowTone: [28, 62, 42, 0.16],
    highlightTone: [255, 236, 198, 0.2],
    vignette: 0.06,
    grain: 0,
  },
  {
    id: "breeze",
    label: "Breeze",
    tag: "AIRY",
    previewCss: "brightness(1.15) contrast(0.98) saturate(1.06) hue-rotate(4deg)",
    gamma: 1.3,
    contrast: 0.06,
    blackLift: 16,
    whiteClip: 255,
    saturation: 1.06,
    warmth: -4,
    tint: 8,
    shadowTone: [36, 78, 82, 0.14],
    highlightTone: [246, 252, 255, 0.22],
    vignette: 0,
    grain: 0,
  },
  {
    id: "seoul",
    label: "Seoul Cool",
    tag: "MIST",
    previewCss: "contrast(0.98) saturate(0.86) brightness(1.08) hue-rotate(-6deg)",
    contrast: 0.08,
    blackLift: 14,
    whiteClip: 255,
    saturation: 0.86,
    warmth: -10,
    tint: 4,
    shadowTone: [38, 56, 78, 0.18],
    highlightTone: [242, 248, 255, 0.22],
    vignette: 0.08,
    grain: 0,
  },
  {
    id: "matcha",
    label: "Zoo Matcha",
    tag: "GREEN",
    previewCss: "contrast(1.1) saturate(1.16) brightness(1.04) hue-rotate(8deg)",
    contrast: 0.15,
    blackLift: 8,
    whiteClip: 253,
    saturation: 1.16,
    warmth: 4,
    tint: 14,
    shadowTone: [18, 64, 48, 0.2],
    highlightTone: [252, 246, 224, 0.18],
    vignette: 0.12,
    grain: 0,
  },
  {
    id: "golden",
    label: "Golden Hr",
    tag: "SUN",
    previewCss: "contrast(1.12) saturate(1.22) sepia(0.16) brightness(1.06)",
    contrast: 0.16,
    blackLift: 4,
    whiteClip: 255,
    saturation: 1.22,
    warmth: 20,
    tint: -4,
    shadowTone: [48, 32, 24, 0.14],
    highlightTone: [255, 214, 156, 0.28],
    vignette: 0.14,
    grain: 0,
  },
  {
    id: "teal",
    label: "Teal Cine",
    tag: "CINE",
    previewCss: "contrast(1.2) saturate(1.14) hue-rotate(-6deg) brightness(1.01)",
    contrast: 0.22,
    blackLift: 4,
    whiteClip: 255,
    saturation: 1.14,
    warmth: 6,
    tint: 2,
    shadowTone: [12, 68, 78, 0.28],
    highlightTone: [255, 218, 174, 0.24],
    vignette: 0.22,
    grain: 0,
  },
  {
    id: "neon",
    label: "Night Pop",
    tag: "POP",
    previewCss: "contrast(1.22) saturate(1.28) brightness(1.02)",
    contrast: 0.26,
    blackLift: 2,
    whiteClip: 255,
    saturation: 1.28,
    warmth: -8,
    tint: -10,
    shadowTone: [46, 20, 88, 0.24],
    highlightTone: [224, 248, 255, 0.18],
    vignette: 0.24,
    grain: 0,
  },
  {
    id: "dazz",
    label: "Dazz CPM",
    tag: "FILM",
    previewCss: "contrast(1.08) saturate(0.92) sepia(0.18) brightness(1.02)",
    contrast: 0.18,
    blackLift: 16,
    whiteClip: 248,
    saturation: 0.94,
    warmth: 12,
    tint: 4,
    shadowTone: [26, 62, 58, 0.26],
    highlightTone: [255, 232, 196, 0.22],
    vignette: 0.34,
    grain: 14,
    leak: "warm-left",
  },
  {
    id: "ccd",
    label: "CCD 2003",
    tag: "DIGI",
    previewCss: "contrast(1.18) saturate(1.1) hue-rotate(-8deg) brightness(1.04)",
    contrast: 0.24,
    blackLift: 6,
    whiteClip: 255,
    saturation: 1.08,
    warmth: -14,
    tint: 6,
    shadowTone: [22, 48, 86, 0.22],
    highlightTone: [224, 245, 255, 0.2],
    vignette: 0.26,
    grain: 9,
    leak: "cool-edge",
  },
  {
    id: "kodak",
    label: "Kodak 400",
    tag: "GOLD",
    previewCss: "contrast(1.1) saturate(1.2) sepia(0.24) brightness(1.04)",
    contrast: 0.16,
    blackLift: 12,
    whiteClip: 250,
    saturation: 1.15,
    warmth: 18,
    tint: -2,
    shadowTone: [56, 36, 20, 0.18],
    highlightTone: [255, 224, 160, 0.28],
    vignette: 0.3,
    grain: 16,
    leak: "warm-corner",
  },
  {
    id: "fuji",
    label: "Fuji Pastel",
    tag: "AIRY",
    previewCss: "contrast(0.96) saturate(0.95) brightness(1.08) hue-rotate(6deg)",
    contrast: 0.1,
    blackLift: 18,
    whiteClip: 252,
    saturation: 0.96,
    warmth: -4,
    tint: 10,
    shadowTone: [34, 72, 68, 0.2],
    highlightTone: [252, 244, 232, 0.24],
    vignette: 0.18,
    grain: 10,
  },
  {
    id: "paris",
    label: "IG Paris",
    tag: "GLOW",
    previewCss: "contrast(1.04) saturate(1.14) sepia(0.12) brightness(1.06)",
    contrast: 0.12,
    blackLift: 14,
    whiteClip: 252,
    saturation: 1.12,
    warmth: 10,
    tint: -8,
    shadowTone: [68, 42, 62, 0.14],
    highlightTone: [255, 226, 220, 0.24],
    vignette: 0.2,
    grain: 6,
  },
  {
    id: "mono",
    label: "Film B&W",
    tag: "TRI-X",
    previewCss: "grayscale(1) contrast(1.24) brightness(1.02)",
    contrast: 0.3,
    blackLift: 14,
    whiteClip: 248,
    saturation: 0,
    warmth: 2,
    tint: 0,
    vignette: 0.4,
    grain: 20,
  },
];

export function getPhotoFilter(id: string | null | undefined): PhotoFilterSpec {
  return PHOTO_FILTERS.find((f) => f.id === id) ?? PHOTO_FILTERS[0]!;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** Deterministic PRNG for clean repeatable film grain */
function makeGrainPattern(strength: number): HTMLCanvasElement | null {
  if (typeof document === "undefined" || strength <= 0) return null;
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  let seed = 1337;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = ((seed >>> 24) / 255 - 0.5) * 2; // -1..1
    const v = clamp255(128 + n * strength * 3.2);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = clamp255(Math.abs(n) * strength * 3.4);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildToneCurve(contrast: number, blackLift: number, whiteClip: number, gamma = 1): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  const span = Math.max(1, whiteClip - blackLift);
  const invGamma = 1 / Math.max(0.5, gamma);
  for (let i = 0; i < 256; i++) {
    const t = Math.pow(i / 255, invGamma);
    // Smooth S-curve blended with linear
    const s = t * t * (3 - 2 * t);
    const curved = t * (1 - contrast) + s * contrast;
    lut[i] = clamp255(blackLift + curved * span);
  }
  return lut;
}

/**
 * Draw an image with cover-fit inside (dx, dy, dw, dh) and apply Dazz Cam / IG
 * color grading, split-toning, light leak, vignette, and film grain.
 */
export function renderFilteredPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  filterId: PhotoFilterId
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;

  const spec = getPhotoFilter(filterId);
  if (spec.id === "original") {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }

  // Work on an offscreen canvas at exact target pixel dimensions for crisp pixel grading
  const off = document.createElement("canvas");
  const pw = Math.max(1, Math.round(dw));
  const ph = Math.max(1, Math.round(dh));
  off.width = pw;
  off.height = ph;
  const octx = off.getContext("2d");
  if (!octx) {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }

  octx.drawImage(img, sx, sy, sw, sh, 0, 0, pw, ph);
  const imageData = octx.getImageData(0, 0, pw, ph);
  const data = imageData.data;
  const lut = buildToneCurve(spec.contrast, spec.blackLift, spec.whiteClip, spec.gamma ?? 1);

  const sat = spec.saturation;
  const warmR = spec.warmth * 0.9;
  const warmB = -spec.warmth * 0.85;
  const tintG = spec.tint * 0.75;
  const sTone = spec.shadowTone;
  const hTone = spec.highlightTone;

  for (let i = 0; i < data.length; i += 4) {
    let r = lut[data[i]!]!;
    let g = lut[data[i + 1]!]!;
    let b = lut[data[i + 2]!]!;

    // Saturation
    if (sat !== 1) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = lum + (r - lum) * sat;
      g = lum + (g - lum) * sat;
      b = lum + (b - lum) * sat;
    }

    // White balance warmth & tint
    r += warmR;
    g += tintG;
    b += warmB;

    // Split toning (shadows vs highlights)
    if (sTone || hTone) {
      const lumNorm = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (sTone && lumNorm < 0.55) {
        const w = (1 - lumNorm / 0.55) * sTone[3];
        r = r * (1 - w) + sTone[0] * w;
        g = g * (1 - w) + sTone[1] * w;
        b = b * (1 - w) + sTone[2] * w;
      }
      if (hTone && lumNorm > 0.45) {
        const w = ((lumNorm - 0.45) / 0.55) * hTone[3];
        r = r * (1 - w) + hTone[0] * w;
        g = g * (1 - w) + hTone[1] * w;
        b = b * (1 - w) + hTone[2] * w;
      }
    }

    data[i] = clamp255(r);
    data[i + 1] = clamp255(g);
    data[i + 2] = clamp255(b);
  }
  octx.putImageData(imageData, 0, 0);

  // Light leak (Dazz / Kodak analog edge flare)
  if (spec.leak === "warm-left") {
    const grad = octx.createRadialGradient(0, ph * 0.35, 0, 0, ph * 0.35, pw * 0.72);
    grad.addColorStop(0, "rgba(255, 132, 64, 0.28)");
    grad.addColorStop(0.55, "rgba(255, 178, 96, 0.10)");
    grad.addColorStop(1, "rgba(255, 178, 96, 0)");
    octx.save();
    octx.globalCompositeOperation = "screen";
    octx.fillStyle = grad;
    octx.fillRect(0, 0, pw, ph);
    octx.restore();
  } else if (spec.leak === "warm-corner") {
    const grad = octx.createRadialGradient(pw * 0.95, ph * 0.1, 0, pw * 0.95, ph * 0.1, pw * 0.8);
    grad.addColorStop(0, "rgba(255, 168, 76, 0.34)");
    grad.addColorStop(0.5, "rgba(255, 118, 62, 0.12)");
    grad.addColorStop(1, "rgba(255, 118, 62, 0)");
    octx.save();
    octx.globalCompositeOperation = "screen";
    octx.fillStyle = grad;
    octx.fillRect(0, 0, pw, ph);
    octx.restore();
  } else if (spec.leak === "cool-edge") {
    const grad = octx.createRadialGradient(pw * 0.1, ph * 0.15, 0, pw * 0.1, ph * 0.15, pw * 0.75);
    grad.addColorStop(0, "rgba(120, 210, 255, 0.18)");
    grad.addColorStop(1, "rgba(120, 210, 255, 0)");
    octx.save();
    octx.globalCompositeOperation = "screen";
    octx.fillStyle = grad;
    octx.fillRect(0, 0, pw, ph);
    octx.restore();
  }

  // Vignette
  if (spec.vignette > 0) {
    const cx = pw / 2;
    const cy = ph / 2;
    const rOuter = Math.hypot(cx, cy);
    const vig = octx.createRadialGradient(cx, cy, rOuter * 0.42, cx, cy, rOuter * 1.05);
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, `rgba(12, 10, 14, ${spec.vignette})`);
    octx.fillStyle = vig;
    octx.fillRect(0, 0, pw, ph);
  }

  // Film grain
  if (spec.grain > 0) {
    const grainTile = makeGrainPattern(spec.grain);
    if (grainTile) {
      const pat = octx.createPattern(grainTile, "repeat");
      if (pat) {
        octx.save();
        octx.globalCompositeOperation = "overlay";
        octx.fillStyle = pat;
        octx.fillRect(0, 0, pw, ph);
        octx.restore();
      }
    }
  }

  ctx.drawImage(off, dx, dy, dw, dh);
}

/**
 * Render a standalone filtered preview data URL (used by PhotoStudio & Artboard
 * so preview and saved output match 100%).
 */
export async function renderFilteredDataUrl(
  photoSrc: string,
  filterId: PhotoFilterId,
  widthPx: number,
  heightPx: number
): Promise<string> {
  if (filterId === "original") return photoSrc;
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = photoSrc;
  });
  if (!img) return photoSrc;
  const c = document.createElement("canvas");
  c.width = widthPx;
  c.height = heightPx;
  const ctx = c.getContext("2d");
  if (!ctx) return photoSrc;
  renderFilteredPhoto(ctx, img, 0, 0, widthPx, heightPx, filterId);
  return c.toDataURL("image/jpeg", 0.9);
}
