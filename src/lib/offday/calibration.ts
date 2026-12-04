/**
 * Visitor side of the admin map (part 3). It reads the one document the admin page writes
 * (localStorage `taptap_offday_admin_map_v1`, schema in `features/offday/admin/schema.ts`)
 * and turns a GPS fix into a point on the v7 map. There is no second storage key or format.
 */
import { latLngToMapPercent, type AffineTransform } from "@/features/offday/admin/affine";
import { loadAdminMap as loadAdminDocument } from "@/features/offday/admin/storage";
import type { OffdayAdminMapDocument } from "@/features/offday/admin/schema";

export type EnclosurePin = {
  id: string;
  x: number;
  y: number;
  lat?: number;
  lng?: number;
  nfc?: string;
};

export type AdminMapData = {
  /** Fitted from the admin anchors that have a GPS fix; null until there are 3. */
  affine: AffineTransform | null;
  pins: Record<string, EnclosurePin>;
};

export const EMPTY_ADMIN_MAP: AdminMapData = { affine: null, pins: {} };

export function adminMapData(doc: OffdayAdminMapDocument): AdminMapData {
  const pins: Record<string, EnclosurePin> = {};
  for (const enclosure of doc.enclosures) {
    pins[enclosure.animalId] = {
      id: enclosure.animalId,
      x: enclosure.mapX,
      y: enclosure.mapY,
      lat: enclosure.lat ?? undefined,
      lng: enclosure.lng ?? undefined,
      nfc: enclosure.nfcTagCode.trim() || undefined,
    };
  }
  return { affine: doc.calibration.transform, pins };
}

/** Parses the admin storage value; anything unreadable yields no calibration. */
export function readAdminMap(storage: Pick<Storage, "getItem"> | null): AdminMapData {
  if (!storage) return EMPTY_ADMIN_MAP;
  try {
    const { document, warning } = loadAdminDocument(storage);
    return warning ? EMPTY_ADMIN_MAP : adminMapData(document);
  } catch {
    return EMPTY_ADMIN_MAP;
  }
}

export function loadAdminMap(): AdminMapData {
  if (typeof window === "undefined") return EMPTY_ADMIN_MAP;
  try {
    return readAdminMap(window.localStorage);
  } catch {
    return EMPTY_ADMIN_MAP;
  }
}

export function latLngToPercent(affine: AffineTransform, lat: number, lng: number): { x: number; y: number } {
  const point = latLngToMapPercent(affine, lat, lng);
  return { x: point.mapX, y: point.mapY };
}
