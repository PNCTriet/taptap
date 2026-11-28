/** Affine lat/lng → map % from part 3's calibration JSON (at least 3 anchors). */

export type CalibrationAnchor = {
  lat: number;
  lng: number;
  x: number;
  y: number;
};

export type AffineMap = {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
};

export type EnclosurePin = {
  id: string;
  x?: number;
  y?: number;
  lat?: number;
  lng?: number;
  nfc?: string;
};

export type AdminMapData = {
  affine: AffineMap | null;
  pins: Record<string, EnclosurePin>;
};

const ADMIN_KEYS = [
  "taptap_offday_admin_v1",
  "taptap_offday_calibration_v1",
  "taptap_offday_map_v1",
];

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function leastSquares(rows: number[][], rhs: number[]): [number, number, number] | null {
  const ata = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const atb = [0, 0, 0];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const y = rhs[i];
    if (!row || y == null) continue;
    for (let c = 0; c < 3; c++) {
      atb[c] = (atb[c] ?? 0) + (row[c] ?? 0) * y;
      for (let d = 0; d < 3; d++) {
        const line = ata[c];
        if (!line) continue;
        line[d] = (line[d] ?? 0) + (row[c] ?? 0) * (row[d] ?? 0);
      }
    }
  }
  return solve3(ata, atb);
}

function solve3(matrix: number[][], rhs: number[]): [number, number, number] | null {
  const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let r = col + 1; r < 3; r++) {
      if (Math.abs(a[r]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = r;
    }
    const pivotRow = a[pivot];
    const colRow = a[col];
    if (!pivotRow || !colRow || Math.abs(pivotRow[col] ?? 0) < 1e-12) return null;
    if (pivot !== col) {
      a[pivot] = colRow;
      a[col] = pivotRow;
    }
    const div = a[col]?.[col] ?? 1;
    for (let c = col; c < 4; c++) {
      const row = a[col];
      if (row) row[c] = (row[c] ?? 0) / div;
    }
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const factor = a[r]?.[col] ?? 0;
      const pivot = a[col];
      for (let c = col; c < 4; c++) {
        const row = a[r];
        if (row && pivot) row[c] = (row[c] ?? 0) - factor * (pivot[c] ?? 0);
      }
    }
  }
  return [a[0]?.[3] ?? 0, a[1]?.[3] ?? 0, a[2]?.[3] ?? 0];
}

export function fitAffine(anchors: CalibrationAnchor[]): AffineMap | null {
  if (anchors.length < 3) return null;
  const rows = anchors.map((anchor) => [anchor.lat, anchor.lng, 1]);
  const xCoef = leastSquares(rows, anchors.map((anchor) => anchor.x));
  const yCoef = leastSquares(rows, anchors.map((anchor) => anchor.y));
  if (!xCoef || !yCoef) return null;
  return {
    a: xCoef[0],
    b: xCoef[1],
    c: xCoef[2],
    d: yCoef[0],
    e: yCoef[1],
    f: yCoef[2],
  };
}

export function latLngToPercent(affine: AffineMap, lat: number, lng: number): { x: number; y: number } {
  return {
    x: affine.a * lat + affine.b * lng + affine.c,
    y: affine.d * lat + affine.e * lng + affine.f,
  };
}

function readAnchor(value: unknown): CalibrationAnchor | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const gps = row.gps && typeof row.gps === "object" ? (row.gps as Record<string, unknown>) : null;
  const map = row.map && typeof row.map === "object" ? (row.map as Record<string, unknown>) : null;
  const lat = num(row.lat) ?? num(row.latitude) ?? (gps ? num(gps.lat) ?? num(gps.latitude) : null);
  const lng = num(row.lng) ?? num(row.lon) ?? num(row.longitude) ?? (gps ? num(gps.lng) ?? num(gps.longitude) : null);
  const x = num(row.x) ?? num(row.mapX) ?? (map ? num(map.x) ?? num(map.mapX) : null);
  const y = num(row.y) ?? num(row.mapY) ?? (map ? num(map.y) ?? num(map.mapY) : null);
  if (lat == null || lng == null || x == null || y == null) return null;
  return { lat, lng, x, y };
}

function readPins(value: unknown): Record<string, EnclosurePin> {
  const pins: Record<string, EnclosurePin> = {};
  const list = Array.isArray(value)
    ? value
    : value && typeof value === "object"
      ? Object.entries(value as Record<string, unknown>).map(([id, pin]) =>
          pin && typeof pin === "object" ? { id, ...(pin as object) } : null
        )
      : [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : typeof row.animalId === "string" ? row.animalId : "";
    if (!id) continue;
    const nfc =
      typeof row.nfc === "string"
        ? row.nfc
        : typeof row.tag === "string"
          ? row.tag
          : typeof row.code === "string"
            ? row.code
            : undefined;
    pins[id] = {
      id,
      x: num(row.x) ?? num(row.mapX) ?? undefined,
      y: num(row.y) ?? num(row.mapY) ?? undefined,
      lat: num(row.lat) ?? num(row.latitude) ?? undefined,
      lng: num(row.lng) ?? num(row.longitude) ?? undefined,
      nfc,
    };
  }
  return pins;
}

export function parseAdminMap(raw: unknown): AdminMapData {
  const empty = { affine: null, pins: {} };
  if (!raw || typeof raw !== "object") return empty;
  const root = raw as Record<string, unknown>;
  const calibration = root.calibration && typeof root.calibration === "object"
    ? (root.calibration as Record<string, unknown>)
    : null;
  const anchorSource =
    (calibration && (calibration.anchors ?? calibration.points)) ??
    root.anchors ??
    root.points ??
    (Array.isArray(root.calibration) ? root.calibration : null);
  const anchors = Array.isArray(anchorSource)
    ? anchorSource.map(readAnchor).filter((anchor): anchor is CalibrationAnchor => anchor != null)
    : [];
  const pins = readPins(root.enclosures ?? root.pins ?? root.animals ?? calibration?.enclosures);
  return { affine: fitAffine(anchors), pins };
}

export function loadAdminMap(): AdminMapData {
  if (typeof window === "undefined") return { affine: null, pins: {} };
  for (const key of ADMIN_KEYS) {
    const raw = window.localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = parseAdminMap(JSON.parse(raw));
      if (parsed.affine || Object.keys(parsed.pins).length) return parsed;
    } catch {
      /* try the next key */
    }
  }
  return { affine: null, pins: {} };
}
