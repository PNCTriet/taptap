/**
 * Affine map between GPS and a point on the v7 map.
 * mapX = a * lat + b * lng + c
 * mapY = d * lat + e * lng + f
 * mapX / mapY are percentages of the image (origin at the top left).
 */

export type AffineTransform = {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  /** Root-mean-square residual, in percentage points of the image. */
  rmsPercent: number;
};

export type AnchorSample = {
  lat: number;
  lng: number;
  mapX: number;
  mapY: number;
};

export type MapPercent = { mapX: number; mapY: number };
export type LatLng = { lat: number; lng: number };

function solve3(matrix: number[][], target: number[]): number[] | null {
  const rows = matrix.map((row, index) => [...row, target[index] ?? 0]);
  for (let col = 0; col < 3; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 3; row += 1) {
      if (Math.abs(rows[row]?.[col] ?? 0) > Math.abs(rows[pivot]?.[col] ?? 0)) pivot = row;
    }
    const pivotRow = rows[pivot];
    const colRow = rows[col];
    if (!pivotRow || !colRow || Math.abs(pivotRow[col] ?? 0) < 1e-12) return null;
    rows[pivot] = colRow;
    rows[col] = pivotRow;
    const divisor = pivotRow[col] ?? 1;
    for (let c = col; c < 4; c += 1) pivotRow[c] = (pivotRow[c] ?? 0) / divisor;
    for (let row = 0; row < 3; row += 1) {
      if (row === col) continue;
      const current = rows[row];
      if (!current) continue;
      const factor = current[col] ?? 0;
      for (let c = col; c < 4; c += 1) current[c] = (current[c] ?? 0) - factor * (pivotRow[c] ?? 0);
    }
  }
  return [rows[0]?.[3] ?? 0, rows[1]?.[3] ?? 0, rows[2]?.[3] ?? 0];
}

/** Least-squares fit. Returns null when fewer than 3 anchors are usable or they sit on one line. */
export function fitAffine(anchors: readonly AnchorSample[]): AffineTransform | null {
  const usable = anchors.filter(
    (anchor) =>
      Number.isFinite(anchor.lat) &&
      Number.isFinite(anchor.lng) &&
      Number.isFinite(anchor.mapX) &&
      Number.isFinite(anchor.mapY)
  );
  if (usable.length < 3) return null;

  const lat0 = usable.reduce((sum, anchor) => sum + anchor.lat, 0) / usable.length;
  const lng0 = usable.reduce((sum, anchor) => sum + anchor.lng, 0) / usable.length;
  const normal = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const xTarget = [0, 0, 0];
  const yTarget = [0, 0, 0];

  for (const anchor of usable) {
    const row = [anchor.lat - lat0, anchor.lng - lng0, 1];
    for (let i = 0; i < 3; i += 1) {
      xTarget[i] = (xTarget[i] ?? 0) + (row[i] ?? 0) * anchor.mapX;
      yTarget[i] = (yTarget[i] ?? 0) + (row[i] ?? 0) * anchor.mapY;
      for (let j = 0; j < 3; j += 1) {
        const line = normal[i];
        if (!line) continue;
        line[j] = (line[j] ?? 0) + (row[i] ?? 0) * (row[j] ?? 0);
      }
    }
  }

  const xSolve = solve3(
    normal.map((row) => [...row]),
    xTarget
  );
  const ySolve = solve3(
    normal.map((row) => [...row]),
    yTarget
  );
  if (!xSolve || !ySolve) return null;

  const [a, b, cShift] = xSolve;
  const [d, e, fShift] = ySolve;
  if (
    a === undefined ||
    b === undefined ||
    cShift === undefined ||
    d === undefined ||
    e === undefined ||
    fShift === undefined
  ) {
    return null;
  }
  const transform: AffineTransform = {
    a,
    b,
    c: cShift - a * lat0 - b * lng0,
    d,
    e,
    f: fShift - d * lat0 - e * lng0,
    rmsPercent: 0,
  };

  let square = 0;
  for (const anchor of usable) {
    const predicted = latLngToMapPercent(transform, anchor.lat, anchor.lng);
    square += (predicted.mapX - anchor.mapX) ** 2 + (predicted.mapY - anchor.mapY) ** 2;
  }
  transform.rmsPercent = Math.sqrt(square / usable.length);
  return transform;
}

export function latLngToMapPercent(transform: AffineTransform, lat: number, lng: number): MapPercent {
  return {
    mapX: transform.a * lat + transform.b * lng + transform.c,
    mapY: transform.d * lat + transform.e * lng + transform.f,
  };
}

export function mapPercentToLatLng(
  transform: AffineTransform,
  mapX: number,
  mapY: number
): LatLng | null {
  const determinant = transform.a * transform.e - transform.b * transform.d;
  if (Math.abs(determinant) < 1e-12) return null;
  const x = mapX - transform.c;
  const y = mapY - transform.f;
  return {
    lat: (transform.e * x - transform.b * y) / determinant,
    lng: (transform.a * y - transform.d * x) / determinant,
  };
}

/* ------------------------------------------------------------------------------------------------
 * Robust fit used by the live map (anchors + enclosures with GPS).
 *
 * The v7 map is a drawing, not a survey, and field GPS is ±5–20 m, so a plain 6-parameter affine
 * from a handful of points can shear wildly (points close together or almost on one line) and throw
 * the walked track off the drawing. So:
 *   1. fit a similarity (scale + rotation + shift, in metres, no shear) — stable from 2+ points;
 *   2. use the full affine only with 5+ points and when it is not badly stretched;
 *   3. drop points that disagree with the rest (a GPS taken at the wrong spot), and refit;
 *   4. bend the result locally so each kept point lands where the admin put it (rubber sheet).
 * ---------------------------------------------------------------------------------------------- */

/** Pixel size of the v7 map drawing (same as `lib/offday/map.ts`). */
const MAP_PX_W = 1715;
const MAP_PX_H = 1085;
const M_PER_DEG_LAT = 111_320;

export type MapControl = AnchorSample & { id: string };

export type ControlFit = {
  id: string;
  /** Distance between where the fit puts this GPS and where the admin pinned it, in metres. */
  errorMeters: number;
  /** Left out of the fit because it disagrees with the other points. */
  ignored: boolean;
};

/** An affine plus the local corrections at the control points. */
export type MapProjection = AffineTransform & {
  method?: "similarity" | "affine";
  warp?: { mapX: number; mapY: number; dx: number; dy: number }[];
  fits?: ControlFit[];
  /** Metres per map % (x), to turn residuals into metres. */
  metersPerPercent?: number;
};

function similarityFit(points: readonly AnchorSample[], mirror = false, origin?: LatLng): AffineTransform | null {
  if (points.length < 2) return null;
  const lat0 = origin?.lat ?? points.reduce((s, p) => s + p.lat, 0) / points.length;
  const lng0 = origin?.lng ?? points.reduce((s, p) => s + p.lng, 0) / points.length;
  const ky = M_PER_DEG_LAT;
  const kx = M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);
  // z = E - iN (north up, y down on the drawing), w = X + iY in pixels; w = a z + b.
  // mirror: a drawing flipped left-right relative to the ground (z = E + iN instead).
  const sign = mirror ? 1 : -1;
  const zs = points.map((p) => ({ re: (p.lng - lng0) * kx, im: sign * (p.lat - lat0) * ky }));
  const ws = points.map((p) => ({ re: (p.mapX * MAP_PX_W) / 100, im: (p.mapY * MAP_PX_H) / 100 }));
  const zm = { re: zs.reduce((s, z) => s + z.re, 0) / zs.length, im: zs.reduce((s, z) => s + z.im, 0) / zs.length };
  const wm = { re: ws.reduce((s, w) => s + w.re, 0) / ws.length, im: ws.reduce((s, w) => s + w.im, 0) / ws.length };
  let numRe = 0;
  let numIm = 0;
  let den = 0;
  zs.forEach((z, i) => {
    const w = ws[i]!;
    const dz = { re: z.re - zm.re, im: z.im - zm.im };
    const dw = { re: w.re - wm.re, im: w.im - wm.im };
    // dw * conj(dz)
    numRe += dw.re * dz.re + dw.im * dz.im;
    numIm += dw.im * dz.re - dw.re * dz.im;
    den += dz.re * dz.re + dz.im * dz.im;
  });
  // Points must be spread on the ground (at least ~15 m) to say anything about scale.
  if (den / points.length < 15 * 15) return null;
  const p = numRe / den;
  const q = numIm / den;
  const bx = wm.re - (p * zm.re - q * zm.im);
  const by = wm.im - (q * zm.re + p * zm.im);
  // X = p E + q N' ... with z = E - iN: X = pE + qN + bx, Y = qE - pN + by.
  const sx = 100 / MAP_PX_W;
  const sy = 100 / MAP_PX_H;
  // With z = E + i·sign·N: X = pE - q·sign·N + bx, Y = qE + p·sign·N + by.
  const aLat = -q * sign * ky;
  const bLng = p * kx;
  const dLat = p * sign * ky;
  const eLng = q * kx;
  const transform: AffineTransform = {
    a: sx * aLat,
    b: sx * bLng,
    c: sx * (bx - bLng * lng0 - aLat * lat0),
    d: sy * dLat,
    e: sy * eLng,
    f: sy * (by - eLng * lng0 - dLat * lat0),
    rmsPercent: 0,
  };
  transform.rmsPercent = rms(transform, points);
  return transform;
}

function rms(transform: AffineTransform, points: readonly AnchorSample[]): number {
  if (!points.length) return 0;
  let square = 0;
  for (const point of points) {
    const at = latLngToMapPercent(transform, point.lat, point.lng);
    square += (at.mapX - point.mapX) ** 2 + (at.mapY - point.mapY) ** 2;
  }
  return Math.sqrt(square / points.length);
}

/** Metres on the ground per 1 % of the map width, from the transform's linear part. */
function metersPerPercent(transform: AffineTransform, lat: number): number {
  const kx = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
  // map-% per metre east / north
  const east = Math.hypot(transform.b / kx, ((transform.e / kx) * MAP_PX_H) / MAP_PX_W);
  const north = Math.hypot(transform.a / M_PER_DEG_LAT, ((transform.d / M_PER_DEG_LAT) * MAP_PX_H) / MAP_PX_W);
  const perMeter = (east + north) / 2;
  return perMeter > 0 ? 1 / perMeter : 0;
}

/** Ratio of the largest to smallest stretch of the affine, in pixels per metre (1 = no shear). */
function stretch(transform: AffineTransform, lat: number): number {
  const kx = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
  const m11 = ((transform.b / kx) * MAP_PX_W) / 100;
  const m12 = ((transform.a / M_PER_DEG_LAT) * MAP_PX_W) / 100;
  const m21 = ((transform.e / kx) * MAP_PX_H) / 100;
  const m22 = ((transform.d / M_PER_DEG_LAT) * MAP_PX_H) / 100;
  const t = m11 * m11 + m12 * m12 + m21 * m21 + m22 * m22;
  const det = Math.abs(m11 * m22 - m12 * m21);
  const disc = Math.sqrt(Math.max(0, t * t - 4 * det * det));
  const big = Math.sqrt((t + disc) / 2);
  const small = Math.sqrt(Math.max(0, (t - disc) / 2));
  return small > 1e-9 ? big / small : Infinity;
}

function errorMeters(transform: AffineTransform, point: AnchorSample, mpp: number): number {
  const at = latLngToMapPercent(transform, point.lat, point.lng);
  return Math.hypot(at.mapX - point.mapX, ((at.mapY - point.mapY) * MAP_PX_H) / MAP_PX_W) * mpp;
}

function bestSimilarity(points: readonly AnchorSample[]): AffineTransform | null {
  const plain = similarityFit(points, false);
  const mirrored = points.length > 2 ? similarityFit(points, true) : null;
  if (plain && mirrored) return mirrored.rmsPercent < plain.rmsPercent * 0.5 ? mirrored : plain;
  return plain ?? mirrored;
}

/** Similarity, or the full affine when there are 5+ points and it is clearly better and not badly stretched. */
function globalFit(points: readonly AnchorSample[]): { transform: AffineTransform; method: "similarity" | "affine" } | null {
  const similar = bestSimilarity(points);
  if (points.length >= 5) {
    const affine = fitAffine(points);
    const lat = points[0]!.lat;
    if (affine && stretch(affine, lat) < 2.5 && (!similar || affine.rmsPercent < similar.rmsPercent * 0.8)) {
      return { transform: affine, method: "affine" };
    }
  }
  return similar ? { transform: similar, method: "similarity" } : null;
}

/** A point further than this from where the others put it is treated as a bad fix. */
const OUTLIER_METERS = 45;

/**
 * Which points agree with each other: every pair of points proposes a similarity, the one most
 * other points agree with (within OUTLIER_METERS) wins. Cheap for the ≤ 60 points an admin places.
 */
function consensus(points: readonly MapControl[]): MapControl[] {
  if (points.length <= 3) return [...points];
  const origin = { lat: points[0]!.lat, lng: points[0]!.lng };
  let best: MapControl[] = [];
  let bestScore = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      for (const mirror of [false, true]) {
        const pair = similarityFit([points[i]!, points[j]!], mirror, origin);
        if (!pair) continue;
        const mpp = metersPerPercent(pair, origin.lat);
        if (!mpp) continue;
        const errors = points.map((p) => errorMeters(pair, p, mpp));
        const inliers = points.filter((_, k) => errors[k]! <= OUTLIER_METERS);
        const score = -inliers.length * 1e6 + errors.reduce((sum, e) => sum + Math.min(e, OUTLIER_METERS), 0);
        if (score < bestScore) {
          bestScore = score;
          best = inliers;
        }
      }
    }
  }
  return best.length >= 3 ? best : [...points];
}

/** Two spread-out GPS points already pin scale, rotation and position (similarity). */
export const MIN_MAP_POINTS = 2;

/** Local bending radius, in map %: a point's correction fades out over about this distance. */
const WARP_RADIUS = 9;

/**
 * Fits the live map from every point with GPS. Returns null with fewer than 2 points or when they
 * are bunched up on the ground. Points far off the others are left out (see `fits`).
 */
export function fitMapProjection(controls: readonly MapControl[]): MapProjection | null {
  const usable = controls.filter(
    (c) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && Number.isFinite(c.mapX) && Number.isFinite(c.mapY)
  );
  if (usable.length < MIN_MAP_POINTS) return null;
  let fit = globalFit(usable);
  if (!fit) return null;
  let kept = [...usable];
  // All points agree with one fit (within OUTLIER_METERS)? Keep them all. Otherwise find the
  // points that agree with each other and leave the rest out.
  const mppAll = metersPerPercent(fit.transform, usable[0]!.lat) || 1;
  if (usable.some((p) => errorMeters(fit!.transform, p, mppAll) > OUTLIER_METERS)) {
    const agreed = consensus(usable);
    if (agreed.length < usable.length) {
      const refit = globalFit(agreed);
      if (refit) {
        kept = agreed;
        fit = refit;
      }
    }
  }
  const { transform, method } = fit;
  const mpp = metersPerPercent(transform, kept[0]!.lat);
  const keptIds = new Set(kept.map((c) => c.id));
  const fits: ControlFit[] = usable.map((c) => ({
    id: c.id,
    errorMeters: errorMeters(transform, c, mpp),
    ignored: !keptIds.has(c.id),
  }));
  const warp = kept.map((c) => {
    const at = latLngToMapPercent(transform, c.lat, c.lng);
    return { mapX: at.mapX, mapY: at.mapY, dx: c.mapX - at.mapX, dy: c.mapY - at.mapY };
  });
  return { ...transform, rmsPercent: rms(transform, kept), method, warp, fits, metersPerPercent: mpp };
}

/** Where a GPS fix lands on the map: the global fit, bent locally toward the control points. */
export function projectLatLng(projection: AffineTransform, lat: number, lng: number): MapPercent {
  const base = latLngToMapPercent(projection, lat, lng);
  const warp = (projection as MapProjection).warp;
  if (!warp?.length) return base;
  let sw = 0.12; // weight of "no correction", so far from every point the fit is left as is
  let sx = 0;
  let sy = 0;
  for (const w of warp) {
    const d2 = (base.mapX - w.mapX) ** 2 + (((base.mapY - w.mapY) * MAP_PX_H) / MAP_PX_W) ** 2;
    const weight = Math.exp(-d2 / (WARP_RADIUS * WARP_RADIUS));
    sw += weight;
    sx += weight * w.dx;
    sy += weight * w.dy;
  }
  return { mapX: base.mapX + sx / sw, mapY: base.mapY + sy / sw };
}
