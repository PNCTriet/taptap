import {
  ADMIN_MAP_STORAGE_KEY,
  applyCalibration,
  createEmptyAdminMap,
  parseAdminMapJson,
  type OffdayAdminMapDocument,
} from "@/variants/op2/features/offday/admin/schema";

export type LoadedAdminMap = {
  document: OffdayAdminMapDocument;
  /** Set when saved JSON could not be read and a fresh map was started. */
  warning: string | null;
};

export function loadAdminMap(storage: Pick<Storage, "getItem"> | null, now?: string): LoadedAdminMap {
  if (!storage) return { document: createEmptyAdminMap(now), warning: null };
  const raw = storage.getItem(ADMIN_MAP_STORAGE_KEY);
  if (!raw) return { document: createEmptyAdminMap(now), warning: null };
  const parsed = parseAdminMapJson(raw);
  if (!parsed.ok) {
    return {
      document: createEmptyAdminMap(now),
      warning: "The saved map could not be read. Started a new one.",
    };
  }
  return { document: parsed.document, warning: null };
}

export function saveAdminMap(storage: Pick<Storage, "setItem">, doc: OffdayAdminMapDocument): void {
  storage.setItem(ADMIN_MAP_STORAGE_KEY, JSON.stringify(applyCalibration(doc)));
}
