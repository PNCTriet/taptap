/**
 * Visitor side of the admin map (part 3). It reads the one document the admin page writes
 * (localStorage `taptap_offday_admin_map_v1`, schema in `features/offday/admin/schema.ts`)
 * and turns a GPS fix into a point on the v7 map. There is no second storage key or format.
 */
import { projectLatLng, type AffineTransform } from "@/variants/op2/features/offday/admin/affine";
import { loadAdminMap as loadAdminDocument } from "@/variants/op2/features/offday/admin/storage";
import { parseAdminMapJson, projectionFor, type OffdayAdminMapDocument } from "@/variants/op2/features/offday/admin/schema";

export type EnclosurePin = {
  id: string;
  x: number;
  y: number;
  lat?: number;
  lng?: number;
  nfc?: string;
  /** Field photo of where the NFC tag is placed. */
  photo?: string;
  note?: string;
};

/** A named point the admin added, shown on the visitor map. */
export type MapPlace = { id: string; name: string; x: number; y: number };

export type AdminMapData = {
  /** Fitted from the admin points that have a GPS fix (a MapProjection, with local bending); null until there are 3. */
  affine: AffineTransform | null;
  pins: Record<string, EnclosurePin>;
  places?: MapPlace[];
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
      photo: enclosure.nfcPhotoUrl?.trim() || undefined,
      note: enclosure.nfcNote?.trim() || undefined,
    };
  }
  const places = doc.calibration.anchors.flatMap((anchor) =>
    anchor.name?.trim() ? [{ id: anchor.id, name: anchor.name.trim(), x: anchor.mapX, y: anchor.mapY }] : []
  );
  return { affine: projectionFor(doc), pins, places };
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
  const point = projectLatLng(affine, lat, lng);
  return { x: point.mapX, y: point.mapY };
}

/** The shared map the admin published (GET /api/offday/map); null when there is none or offline. */
export async function fetchSharedMapDocument(): Promise<OffdayAdminMapDocument | null> {
  try {
    const res = await fetch("/api/offday/map", { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { document?: unknown };
    if (!body.document) return null;
    const parsed = parseAdminMapJson(body.document);
    return parsed.ok ? parsed.document : null;
  } catch {
    return null;
  }
}
