/**
 * Admin map document for Off Day at Thảo Cầm Viên.
 * The visitor map reads this JSON to turn a GPS fix into a point on map-v3:
 *   mapX = a * lat + b * lng + c
 *   mapY = d * lat + e * lng + f
 * Percentages use the top-left of `public/offday/map-v3.webp`.
 * Enclosure mapX / mapY are cell centers, the same coordinates as demo-v5.
 */
import { z } from "zod";
import { ANIMALS } from "@/data/offday/animals";
import { MAP_IMAGE } from "@/lib/offday/map";
import { fitAffine, type AffineTransform } from "@/features/offday/admin/affine";

export const OFFDAY_ADMIN_MAP_SCHEMA = "taptap.offday.admin-map" as const;
export const OFFDAY_ADMIN_MAP_VERSION = 1 as const;
export const OFFDAY_MAP_IMAGE = "map-v3.webp" as const;
/** Same asset as the visitor map (`src/lib/offday/map.ts`). */
export const OFFDAY_MAP_IMAGE_SRC = MAP_IMAGE;
export const ADMIN_MAP_STORAGE_KEY = "taptap_offday_admin_map_v1";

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
  mapX: percent,
  mapY: percent,
  lat: latitude.nullable(),
  lng: longitude.nullable(),
  accuracyMeters: z.number().finite().nonnegative().nullable(),
  samples: z.number().int().nonnegative().max(20),
});

export const adminEnclosureSchema = z.object({
  animalId: z.string().refine((id) => animalIds.has(id), { message: "Unknown enclosure" }),
  mapX: percent,
  mapY: percent,
  nfcTagCode,
  lat: latitude.nullable(),
  lng: longitude.nullable(),
  accuracyMeters: z.number().finite().nonnegative().nullable(),
  samples: z.number().int().nonnegative().max(20),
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
      anchors: z.array(calibrationAnchorSchema).max(12),
      transform: affineTransformSchema.nullable(),
    }),
    enclosures: z.array(adminEnclosureSchema).length(ANIMALS.length),
    updatedAt: z.string().datetime(),
  })
  .superRefine((doc, ctx) => {
    const seenAnimals = new Set<string>();
    doc.enclosures.forEach((enclosure, index) => {
      if (seenAnimals.has(enclosure.animalId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["enclosures", index, "animalId"],
          message: "Duplicate enclosure",
        });
      }
      seenAnimals.add(enclosure.animalId);
    });
    for (const animal of ANIMALS) {
      if (!seenAnimals.has(animal.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["enclosures"],
          message: `Missing enclosure ${animal.id}`,
        });
      }
    }
    const seenTags = new Set<string>();
    doc.enclosures.forEach((enclosure, index) => {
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
      }
    );
  });
  const samples = doc.calibration.anchors.flatMap((anchor) =>
    anchor.lat === null || anchor.lng === null
      ? []
      : [{ lat: anchor.lat, lng: anchor.lng, mapX: anchor.mapX, mapY: anchor.mapY }]
  );
  return {
    ...doc,
    enclosures,
    calibration: {
      anchors: doc.calibration.anchors,
      transform: fitAffine(samples),
    },
  };
}

export function calibrationFixCount(doc: OffdayAdminMapDocument): number {
  return doc.calibration.anchors.filter((anchor) => anchor.lat !== null && anchor.lng !== null).length;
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
