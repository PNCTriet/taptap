/**
 * Admin map document for Off Day at Thảo Cầm Viên.
 * The visitor map reads this JSON to turn a GPS fix into a point on the v7 map:
 *   mapX = a * lat + b * lng + c
 *   mapY = d * lat + e * lng + f
 * Percentages use the top-left of `public/offday/map-v7.png`.
 * Enclosure mapX / mapY are cell centers, the same coordinates as demo-v5.
 */
import { z } from "zod";
import { ANIMALS } from "@/variants/op2/data/offday/animals";
import { MAP_IMAGE } from "@/variants/op2/lib/offday/map";
import { fitMapProjection, type AffineTransform, type MapControl, type MapProjection } from "@/variants/op2/features/offday/admin/affine";

export const OFFDAY_ADMIN_MAP_SCHEMA = "taptap.offday.admin-map" as const;
export const OFFDAY_ADMIN_MAP_VERSION = 1 as const;
export const OFFDAY_MAP_IMAGE = "map-v7.png" as const;
/** Same asset as the visitor map (`src/lib/offday/map.ts`). */
export const OFFDAY_MAP_IMAGE_SRC = MAP_IMAGE;
export const ADMIN_MAP_STORAGE_KEY = "taptap_offday_admin_map_v1";
/** Calibration points the admin can place (more points = a closer fit in the field). */
export const MAX_ANCHORS = 40;

const animalIds = new Set(ANIMALS.map((animal) => animal.id));

const percent = z.number().finite().min(0).max(100);
const latitude = z.number().finite().gte(-90).lte(90);
const longitude = z.number().finite().gte(-180).lte(180);

const nfcTagCode = z
  .string()
  .trim()
  .max(64)
  .refine((value) => value === "" || /^[a-zA-Z0-9_-]{6,64}$/.test(value), {
    message: "NFC tag code must be 6–64 letters, numbers, hyphens, or underscores",
  });

export const affineTransformSchema = z.object({
  a: z.number().finite(),
  b: z.number().finite(),
  c: z.number().finite(),
  d: z.number().finite(),
  e: z.number().finite(),
  f: z.number().finite(),
  rmsPercent: z.number().finite().nonnegative(),
});

export const calibrationAnchorSchema = z.object({
  id: z.string().trim().min(1).max(80),
  /** Optional name. A named point is also shown on every visitor's map (gate, toilet, café…). */
  name: z.string().trim().max(60).optional(),
  mapX: percent,
  mapY: percent,
  lat: latitude.nullable(),
  lng: longitude.nullable(),
  accuracyMeters: z.number().finite().nonnegative().nullable(),
  samples: z.number().int().nonnegative().max(20),
  /** When this point was last changed (ISO). Lets two admin phones merge instead of overwrite. */
  editedAt: z.string().max(40).optional(),
});

/** Photo of where the NFC tag is hung or stuck at the enclosure (Supabase Storage public URL). */
const photoUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value === "" || /^https?:\/\//.test(value) || value.startsWith("/"), { message: "Photo must be a URL" });

export const adminEnclosureSchema = z.object({
  animalId: z.string().trim().min(1).max(80),
  mapX: percent,
  mapY: percent,
  nfcTagCode,
  lat: latitude.nullable(),
  lng: longitude.nullable(),
  accuracyMeters: z.number().finite().nonnegative().nullable(),
  samples: z.number().int().nonnegative().max(20),
  /** Field photo of the NFC spot, shown to visitors on the map. Older documents have none. */
  nfcPhotoUrl: photoUrl.default(""),
  /** Field note for the NFC spot (height, shade, landmark…). */
  nfcNote: z.string().max(280).default(""),
  /** When this enclosure was last changed (ISO), for merging edits from several admin phones. */
  editedAt: z.string().max(40).optional(),
});

export const offdayAdminMapSchema = z
  .object({
    schema: z.literal(OFFDAY_ADMIN_MAP_SCHEMA),
    schemaVersion: z.literal(OFFDAY_ADMIN_MAP_VERSION),
    venue: z.object({
      slug: z.literal("thao-cam-vien"),
      nameEn: z.string().trim().min(1),
      nameVi: z.string().trim().min(1),
    }),
    mapImage: z.literal(OFFDAY_MAP_IMAGE),
    calibration: z.object({
      anchors: z.array(calibrationAnchorSchema).max(MAX_ANCHORS),
      /** Ids of anchors an admin deleted, so a merge with an older copy does not bring them back. */
      removed: z.array(z.string().max(80)).max(1000).optional(),
      transform: affineTransformSchema.nullable(),
    }),
    enclosures: z.array(adminEnclosureSchema),
    updatedAt: z.string().datetime(),
  })
  .superRefine((doc, ctx) => {
    const seenAnimals = new Set<string>();
    doc.enclosures.forEach((enclosure, index) => {
      if (!animalIds.has(enclosure.animalId)) return;
      if (seenAnimals.has(enclosure.animalId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["enclosures", index, "animalId"],
          message: "Duplicate enclosure",
        });
      }
      seenAnimals.add(enclosure.animalId);
    });
    const seenTags = new Set<string>();
    doc.enclosures.forEach((enclosure, index) => {
      if (!animalIds.has(enclosure.animalId)) return;
      const tag = enclosure.nfcTagCode.toLowerCase();
      if (!tag) return;
      if (seenTags.has(tag)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["enclosures", index, "nfcTagCode"],
          message: "Duplicate NFC tag code",
        });
      }
      seenTags.add(tag);
    });
    const seenAnchors = new Set<string>();
    doc.calibration.anchors.forEach((anchor, index) => {
      if (seenAnchors.has(anchor.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["calibration", "anchors", index, "id"],
          message: "Duplicate anchor",
        });
      }
      seenAnchors.add(anchor.id);
      const hasLat = anchor.lat !== null;
      const hasLng = anchor.lng !== null;
      if (hasLat !== hasLng) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["calibration", "anchors", index],
          message: "An anchor needs both latitude and longitude",
        });
      }
    });
  });

export type CalibrationAnchor = z.infer<typeof calibrationAnchorSchema>;
export type AdminEnclosure = z.infer<typeof adminEnclosureSchema>;
export type OffdayAdminMapDocument = z.infer<typeof offdayAdminMapSchema>;

export function createEmptyAdminMap(now = "2026-01-01T00:00:00.000Z"): OffdayAdminMapDocument {
  return applyCalibration({
    schema: OFFDAY_ADMIN_MAP_SCHEMA,
    schemaVersion: OFFDAY_ADMIN_MAP_VERSION,
    venue: {
      slug: "thao-cam-vien",
      nameEn: "Saigon Zoo",
      nameVi: "Thảo Cầm Viên",
    },
    mapImage: OFFDAY_MAP_IMAGE,
    calibration: { anchors: [], transform: null },
    enclosures: ANIMALS.map((animal) => ({
      animalId: animal.id,
      mapX: animal.cell.x,
      mapY: animal.cell.y,
      nfcTagCode: "",
      lat: null,
      lng: null,
      accuracyMeters: null,
      samples: 0,
      nfcPhotoUrl: "",
      nfcNote: "",
    })),
    updatedAt: now,
  });
}

/** Reorders enclosures to the shared animal list and refits the affine from anchors that have GPS. */
export function applyCalibration(doc: OffdayAdminMapDocument): OffdayAdminMapDocument {
  const byId = new Map(doc.enclosures.map((enclosure) => [enclosure.animalId, enclosure]));
  const enclosures = ANIMALS.map((animal) => {
    const existing = byId.get(animal.id);
    return (
      existing ?? {
        animalId: animal.id,
        mapX: animal.cell.x,
        mapY: animal.cell.y,
        nfcTagCode: "",
        lat: null,
        lng: null,
        accuracyMeters: null,
        samples: 0,
        nfcPhotoUrl: "",
        nfcNote: "",
      }
    );
  });
  // Anchors and enclosures that have a GPS fix both pin the drawing to the ground, so noting
  // each enclosure's coordinates in the field also calibrates the map.
  const projection = fitMapProjection(mapControls({ ...doc, enclosures }));
  return {
    ...doc,
    enclosures,
    calibration: {
      ...doc.calibration,
      transform: projection ? plainTransform(projection) : null,
    },
  };
}

function plainTransform(t: AffineTransform): AffineTransform {
  return { a: t.a, b: t.b, c: t.c, d: t.d, e: t.e, f: t.f, rmsPercent: t.rmsPercent };
}

/** Anchors and enclosures with a GPS fix: what the live map is fitted from. */
export function mapControls(doc: Pick<OffdayAdminMapDocument, "calibration" | "enclosures">): MapControl[] {
  return [
    ...doc.calibration.anchors.map((point) => ({ ...point, id: point.id })),
    ...doc.enclosures.map((point) => ({ ...point, id: point.animalId })),
  ].flatMap((point) =>
    point.lat === null || point.lng === null
      ? []
      : [{ id: point.id, lat: point.lat, lng: point.lng, mapX: point.mapX, mapY: point.mapY }]
  );
}

/**
 * The live projection (fit + local bending + per-point errors), rebuilt from the points so every
 * phone gets the same result as the admin page, whatever transform an older version stored.
 */
export function projectionFor(doc: Pick<OffdayAdminMapDocument, "calibration" | "enclosures">): MapProjection | null {
  return fitMapProjection(mapControls(doc));
}

/** GPS points the map is fitted from: anchors and enclosures with a fix. */
export function calibrationFixCount(doc: OffdayAdminMapDocument): number {
  return [...doc.calibration.anchors, ...doc.enclosures].filter((point) => point.lat !== null && point.lng !== null).length;
}

export type AdminMapParseResult =
  | { ok: true; document: OffdayAdminMapDocument }
  | { ok: false; error: string };

export function parseAdminMapJson(input: unknown): AdminMapParseResult {
  let value = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input) as unknown;
    } catch {
      return { ok: false, error: "That file is not JSON." };
    }
  }
  const parsed = offdayAdminMapSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") ?? "document";
    return { ok: false, error: issue ? `${path}: ${issue.message}` : "Invalid map file." };
  }
  return { ok: true, document: applyCalibration(parsed.data) };
}

export function serializeAdminMap(doc: OffdayAdminMapDocument): string {
  return JSON.stringify(applyCalibration(doc), null, 2);
}

export function transformOf(doc: OffdayAdminMapDocument): AffineTransform | null {
  return doc.calibration.transform;
}

function hasGps(point: { lat: number | null; lng: number | null }) {
  return point.lat !== null && point.lng !== null;
}

/** Which copy of one point to keep: the later edit; with no edit times, the one that has GPS. */
function newer<T extends { editedAt?: string; lat: number | null; lng: number | null }>(theirs: T, mine: T): T {
  const a = theirs.editedAt ?? "";
  const b = mine.editedAt ?? "";
  if (a !== b) return a > b ? theirs : mine;
  if (hasGps(theirs) !== hasGps(mine)) return hasGps(theirs) ? theirs : mine;
  return mine;
}

/**
 * Merges two copies of the admin map point by point (two admin phones in the field, or this
 * browser's copy vs the shared one), so nobody's GPS points are lost to a whole-document overwrite.
 */
export function mergeAdminMaps(theirs: OffdayAdminMapDocument, mine: OffdayAdminMapDocument): OffdayAdminMapDocument {
  const removed = [...new Set([...(theirs.calibration.removed ?? []), ...(mine.calibration.removed ?? [])])];
  const gone = new Set(removed);
  const anchors = new Map<string, CalibrationAnchor>();
  for (const item of theirs.calibration.anchors) if (!gone.has(item.id)) anchors.set(item.id, item);
  for (const item of mine.calibration.anchors) {
    if (gone.has(item.id)) continue;
    const other = anchors.get(item.id);
    anchors.set(item.id, other ? newer(other, item) : item);
  }
  const mineEnclosures = new Map(mine.enclosures.map((item) => [item.animalId, item]));
  const enclosures = theirs.enclosures.map((item) => {
    const other = mineEnclosures.get(item.animalId);
    return other ? newer(item, other) : item;
  });
  for (const item of mine.enclosures) if (!enclosures.some((e) => e.animalId === item.animalId)) enclosures.push(item);
  return applyCalibration({
    ...theirs,
    calibration: {
      anchors: [...anchors.values()].slice(0, MAX_ANCHORS),
      removed: removed.slice(-1000),
      transform: null,
    },
    enclosures,
    updatedAt: theirs.updatedAt > mine.updatedAt ? theirs.updatedAt : mine.updatedAt,
  });
}

/** True when two copies hold the same points (ignores the document time stamp). */
export function samePoints(a: OffdayAdminMapDocument, b: OffdayAdminMapDocument): boolean {
  const strip = (doc: OffdayAdminMapDocument) =>
    JSON.stringify({ anchors: doc.calibration.anchors, removed: doc.calibration.removed ?? [], enclosures: doc.enclosures });
  return strip(a) === strip(b);
}
