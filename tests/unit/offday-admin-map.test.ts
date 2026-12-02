import { describe, expect, it } from "vitest";
import { ANIMALS } from "@/data/offday/animals";
import { fitAffine, latLngToMapPercent, mapPercentToLatLng } from "@/features/offday/admin/affine";
import { averageGeoReadings } from "@/features/offday/admin/gps";
import {
  ADMIN_MAP_STORAGE_KEY,
  applyCalibration,
  createEmptyAdminMap,
  parseAdminMapJson,
  serializeAdminMap,
} from "@/features/offday/admin/schema";
import { loadAdminMap, saveAdminMap } from "@/features/offday/admin/storage";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

describe("affine calibration", () => {
  const anchors = [
    { lat: 10.786, lng: 106.704, mapX: 20, mapY: 80 },
    { lat: 10.786, lng: 106.707, mapX: 80, mapY: 78 },
    { lat: 10.79, lng: 106.7055, mapX: 50, mapY: 18 },
  ];

  it("fits three spread-out anchors and inverts the result", () => {
    const transform = fitAffine(anchors);
    expect(transform).not.toBeNull();
    if (!transform) return;
    for (const anchor of anchors) {
      const point = latLngToMapPercent(transform, anchor.lat, anchor.lng);
      expect(point.mapX).toBeCloseTo(anchor.mapX, 4);
      expect(point.mapY).toBeCloseTo(anchor.mapY, 4);
      const back = mapPercentToLatLng(transform, anchor.mapX, anchor.mapY);
      expect(back?.lat).toBeCloseTo(anchor.lat, 5);
      expect(back?.lng).toBeCloseTo(anchor.lng, 5);
    }
    expect(transform.rmsPercent).toBeLessThan(0.01);
  });

  it("rejects a line of anchors and a pair of anchors", () => {
    expect(
      fitAffine([
        { lat: 10, lng: 106, mapX: 10, mapY: 10 },
        { lat: 10.001, lng: 106.001, mapX: 20, mapY: 20 },
        { lat: 10.002, lng: 106.002, mapX: 30, mapY: 30 },
      ])
    ).toBeNull();
    expect(fitAffine(anchors.slice(0, 2))).toBeNull();
  });

  it("keeps a fourth anchor in a least-squares fit", () => {
    const transform = fitAffine([
      ...anchors,
      { lat: 10.788, lng: 106.706, mapX: 62, mapY: 48 },
    ]);
    expect(transform).not.toBeNull();
    expect(transform?.rmsPercent).toBeGreaterThan(0);
  });
});

describe("admin map document", () => {
  it("starts with the 12 doodle cells and no calibration", () => {
    const doc = createEmptyAdminMap("2026-03-01T00:00:00.000Z");
    expect(doc.schema).toBe("taptap.offday.admin-map");
    expect(doc.mapImage).toBe("map-v3.webp");
    expect(doc.enclosures).toHaveLength(12);
    expect(doc.enclosures.map((item) => item.animalId)).toEqual(ANIMALS.map((animal) => animal.id));
    expect(doc.enclosures.find((item) => item.animalId === "voi")?.mapX).toBe(
      ANIMALS.find((animal) => animal.id === "voi")?.cell.x
    );
    expect(doc.calibration.transform).toBeNull();
    const parsed = parseAdminMapJson(serializeAdminMap(doc));
    expect(parsed.ok).toBe(true);
  });

  it("refits the transform from anchors and rejects a bad file", () => {
    const doc = createEmptyAdminMap("2026-03-01T00:00:00.000Z");
    doc.calibration.anchors = [
      { id: "a", mapX: 20, mapY: 80, lat: 10.786, lng: 106.704, accuracyMeters: 8, samples: 3 },
      { id: "b", mapX: 80, mapY: 78, lat: 10.786, lng: 106.707, accuracyMeters: 6, samples: 3 },
      { id: "c", mapX: 50, mapY: 18, lat: 10.79, lng: 106.7055, accuracyMeters: 5, samples: 3 },
    ];
    doc.enclosures = doc.enclosures.map((item) =>
      item.animalId === "voi" ? { ...item, nfcTagCode: "tcv-voi-01", lat: 10.788, lng: 106.7052, accuracyMeters: 4, samples: 3 } : item
    );
    const fitted = applyCalibration(doc);
    expect(fitted.calibration.transform).not.toBeNull();
    const roundTrip = parseAdminMapJson(JSON.stringify({ ...fitted, calibration: { ...fitted.calibration, transform: null } }));
    expect(roundTrip.ok).toBe(true);
    if (roundTrip.ok) expect(roundTrip.document.calibration.transform?.a).toBeCloseTo(fitted.calibration.transform?.a ?? 0, 6);

    const broken = parseAdminMapJson("{");
    expect(broken.ok).toBe(false);
    const duplicate = parseAdminMapJson({
      ...fitted,
      enclosures: fitted.enclosures.map((item) => ({ ...item, nfcTagCode: item.animalId === "huou" ? "tcv-voi-01" : item.nfcTagCode })),
    });
    expect(duplicate.ok).toBe(false);
  });

  it("drops removed enclosures from an older map and keeps calibrated pins", () => {
    const doc = createEmptyAdminMap("2026-03-01T00:00:00.000Z");
    const legacy = {
      ...doc,
      enclosures: [
        ...doc.enclosures
          .filter((item) => item.animalId !== "gaumeo")
          .map((item) => (item.animalId === "voi" ? { ...item, mapX: 44 } : item)),
        { animalId: "sutu", mapX: 12, mapY: 9.9, nfcTagCode: "tcv-lion", lat: null, lng: null, accuracyMeters: null, samples: 0 },
        { animalId: "capybara", mapX: 50, mapY: 64, nfcTagCode: "", lat: null, lng: null, accuracyMeters: null, samples: 0 },
      ],
    };
    const parsed = parseAdminMapJson(legacy);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.document.enclosures).toHaveLength(12);
    expect(parsed.document.enclosures.find((item) => item.animalId === "voi")?.mapX).toBe(44);
    expect(parsed.document.enclosures.some((item) => item.animalId === "sutu" || item.animalId === "capybara")).toBe(false);
    expect(parsed.document.enclosures.find((item) => item.animalId === "gaumeo")?.mapY).toBeCloseTo(36.49);
  });

  it("saves to its own localStorage key and recovers from corrupt JSON", () => {
    const storage = memoryStorage();
    const doc = createEmptyAdminMap("2026-03-01T00:00:00.000Z");
    saveAdminMap(storage, doc);
    expect(storage.getItem(ADMIN_MAP_STORAGE_KEY)).toContain("thao-cam-vien");
    expect(loadAdminMap(storage).warning).toBeNull();
    storage.setItem(ADMIN_MAP_STORAGE_KEY, "{nope");
    expect(loadAdminMap(storage, "2026-03-02T00:00:00.000Z").warning).toMatch(/could not be read/);
  });
});

describe("GPS averaging", () => {
  it("averages latitude, longitude, and accuracy", () => {
    const fix = averageGeoReadings([
      { lat: 10.787, lng: 106.705, accuracyMeters: 12 },
      { lat: 10.789, lng: 106.707, accuracyMeters: 8 },
    ]);
    expect(fix?.lat).toBeCloseTo(10.788, 6);
    expect(fix?.lng).toBeCloseTo(106.706, 6);
    expect(fix?.accuracyMeters).toBe(10);
    expect(fix?.samples).toBe(2);
    expect(averageGeoReadings([])).toBeNull();
  });
});
