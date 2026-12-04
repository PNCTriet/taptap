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
