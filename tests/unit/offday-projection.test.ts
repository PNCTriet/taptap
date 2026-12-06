import { describe, expect, it } from "vitest";
import { fitMapProjection, latLngToMapPercent, projectLatLng, type MapControl } from "@/features/offday/admin/affine";

// A fake zoo ~600 m x 380 m, drawn north-up: 0–100 % x = 600 m east, 0–100 % y = 380 m south.
const LAT0 = 10.7885;
const LNG0 = 106.7035;
const kx = 111_320 * Math.cos((LAT0 * Math.PI) / 180);
function ground(mapX: number, mapY: number) {
  return { lat: LAT0 - ((mapY / 100) * 380) / 111_320, lng: LNG0 + ((mapX / 100) * 600) / kx };
}
function control(id: string, mapX: number, mapY: number, shiftMeters = 0): MapControl {
  const g = ground(mapX, mapY);
  return { id, mapX, mapY, lat: g.lat, lng: g.lng + shiftMeters / kx };
}

describe("fitMapProjection", () => {
  it("works from two far-apart points (similarity)", () => {
    const projection = fitMapProjection([control("a", 10, 20), control("b", 80, 70)]);
    expect(projection).not.toBeNull();
    const mid = ground(40, 50);
    const at = projectLatLng(projection!, mid.lat, mid.lng);
    expect(at.mapX).toBeCloseTo(40, 0);
    expect(at.mapY).toBeCloseTo(50, 0);
  });

  it("refuses points bunched on the ground", () => {
    expect(fitMapProjection([control("a", 50, 50), control("b", 50.5, 50.5), control("c", 50.2, 50.9)])).toBeNull();
  });

  it("leaves out a point whose GPS was taken at the wrong place and keeps the track on the map", () => {
    const controls = [
      control("a", 10, 15),
      control("b", 85, 20),
      control("c", 20, 85),
      control("d", 80, 80),
      control("e", 50, 50),
      control("bad", 30, 30, 400), // GPS 400 m east of where it was pinned
    ];
    const projection = fitMapProjection(controls)!;
    expect(projection.fits!.find((f) => f.id === "bad")!.ignored).toBe(true);
    expect(projection.fits!.filter((f) => f.ignored)).toHaveLength(1);
    for (const [x, y] of [
      [5, 5],
      [95, 95],
      [50, 30],
    ] as const) {
      const g = ground(x, y);
      const at = projectLatLng(projection, g.lat, g.lng);
      expect(Math.abs(at.mapX - x)).toBeLessThan(1);
      expect(Math.abs(at.mapY - y)).toBeLessThan(1);
    }
  });

  it("bends locally so a pinned point lands close to its pin even when the drawing is not to scale", () => {
    const controls = [control("a", 10, 15), control("b", 85, 20), control("c", 20, 85), control("d", 80, 80)];
    // The artist drew this enclosure 6 % further right than it is on the ground.
    const off = { ...control("e", 50, 50), mapX: 56 };
    const projection = fitMapProjection([...controls, off])!;
    const global = latLngToMapPercent(projection, off.lat, off.lng);
    const bent = projectLatLng(projection, off.lat, off.lng);
    expect(Math.abs(bent.mapX - 56)).toBeLessThan(Math.abs(global.mapX - 56));
    expect(Math.abs(bent.mapX - 56)).toBeLessThan(1);
    // Far from it, the bending fades out.
    const corner = ground(10, 15);
    expect(Math.abs(projectLatLng(projection, corner.lat, corner.lng).mapX - 10)).toBeLessThan(1.5);
  });
});

import { createEmptyAdminMap, mergeAdminMaps } from "@/features/offday/admin/schema";

describe("mergeAdminMaps", () => {
  it("keeps GPS points typed on either phone instead of overwriting the whole map", () => {
    const shared = createEmptyAdminMap("2026-12-06T04:00:00.000Z");
    const mine = createEmptyAdminMap("2026-12-06T03:00:00.000Z");
    const [first, second] = [shared.enclosures[0]!.animalId, shared.enclosures[1]!.animalId];
    shared.enclosures[0] = { ...shared.enclosures[0]!, lat: 10.79, lng: 106.70, editedAt: "2026-12-06T04:00:00.000Z" };
    mine.enclosures[1] = { ...mine.enclosures[1]!, lat: 10.788, lng: 106.704, editedAt: "2026-12-06T03:00:00.000Z" };
    mine.calibration.anchors = [
      { id: "anchor-x", mapX: 5, mapY: 5, lat: 10.787, lng: 106.701, accuracyMeters: 6, samples: 3 },
    ];
    const merged = mergeAdminMaps(shared, mine);
    expect(merged.enclosures.find((e) => e.animalId === first)!.lat).toBe(10.79);
    expect(merged.enclosures.find((e) => e.animalId === second)!.lat).toBe(10.788);
    expect(merged.calibration.anchors.map((a) => a.id)).toEqual(["anchor-x"]);
  });

  it("does not bring back an anchor someone deleted", () => {
    const shared = createEmptyAdminMap();
    const mine = createEmptyAdminMap();
    mine.calibration.anchors = [{ id: "anchor-x", mapX: 5, mapY: 5, lat: null, lng: null, accuracyMeters: null, samples: 0 }];
    shared.calibration.removed = ["anchor-x"];
    expect(mergeAdminMaps(shared, mine).calibration.anchors).toHaveLength(0);
  });
});

import { adminMapData } from "@/lib/offday/calibration";

describe("named admin points", () => {
  it("are shown on the visitor map; unnamed anchors stay hidden", () => {
    const doc = createEmptyAdminMap();
    doc.calibration.anchors = [
      { id: "anchor-a", name: "Cổng 2", mapX: 10, mapY: 20, lat: null, lng: null, accuracyMeters: null, samples: 0 },
      { id: "anchor-b", mapX: 30, mapY: 40, lat: null, lng: null, accuracyMeters: null, samples: 0 },
    ];
    expect(adminMapData(doc).places).toEqual([{ id: "anchor-a", name: "Cổng 2", x: 10, y: 20 }]);
  });
});
