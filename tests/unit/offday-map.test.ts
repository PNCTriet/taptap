import { describe, expect, it } from "vitest";
import { getAnimal } from "@/data/offday/animals";
import { PATH_GRAPH } from "@/data/offday/path-graph";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ADMIN_MAP_STORAGE_KEY, createEmptyAdminMap } from "@/features/offday/admin/schema";
import { saveAdminMap } from "@/features/offday/admin/storage";
import { shortestPath } from "@/features/offday/wrapped/route";
import { EMPTY_ADMIN_MAP, latLngToPercent, readAdminMap } from "@/lib/offday/calibration";
import { WRAPPED_PATH } from "@/lib/offday/map";
import { animalForTag, routeBetween, walkMinutes } from "@/lib/offday/route";

describe("Off Day path graph", () => {
  it("routes from Gate A to the elephant along the extracted paths", () => {
    const route = routeBetween("cong-a", "voi");
    expect(route).not.toBeNull();
    expect(route!.path[0]).toBe(PATH_GRAPH.animalSnap["cong-a"]?.attach);
    expect(route!.path.at(-1)).toBe(PATH_GRAPH.animalSnap.voi?.attach);
    expect(route!.dist).toBeGreaterThan(50);
    expect(walkMinutes(379)).toBe(5);
    expect(getAnimal("voi")?.cell.x).toBe(PATH_GRAPH.animalSnap.voi?.mapX);
  });

  it("reads an animal id from a tag, including /offday?tag=", () => {
    expect(animalForTag("VOI")?.id).toBe("voi");
    expect(animalForTag("https://taptap.example/offday?tag=sutu")).toBeUndefined();
    expect(animalForTag("https://taptap.example/offday?tag=huou")?.id).toBe("huou");
    expect(animalForTag("nope")).toBeUndefined();
    expect(animalForTag("gate-deer", { nai: "gate-deer" })?.id).toBe("huousao");
  });

  it("reads GPS calibration and NFC codes from the admin map document", () => {
    const doc = createEmptyAdminMap("2026-11-28T00:00:00.000Z");
    const anchor = (id: string, mapX: number, mapY: number, lat: number, lng: number) => ({
      id,
      mapX,
      mapY,
      lat,
      lng,
      accuracyMeters: 5,
      samples: 3,
    });
    doc.calibration.anchors = [
      anchor("a", 0, 0, 10, 106),
      anchor("b", 100, 0, 11, 106),
      anchor("c", 0, 100, 10, 107),
      anchor("d", 100, 100, 11, 107),
      anchor("e", 100, 50, 11, 106.5),
    ];
    doc.enclosures = doc.enclosures.map((e) => (e.animalId === "voi" ? { ...e, nfcTagCode: "elephant-01" } : e));
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    expect(ADMIN_MAP_STORAGE_KEY).toBe("taptap_offday_admin_map_v1");
    expect(readAdminMap(storage).affine).toBeNull();
    saveAdminMap(storage, doc);
    const data = readAdminMap(storage);
    expect(data.affine).not.toBeNull();
    const mid = latLngToPercent(data.affine!, 10.5, 106.5);
    expect(mid.x).toBeCloseTo(50, 3);
    expect(mid.y).toBeCloseTo(50, 3);
    expect(data.pins.voi?.nfc).toBe("elephant-01");
    expect(data.pins.sutu).toBeUndefined();
    expect(data.pins.gaumeo?.nfc).toBeUndefined();
    expect(animalForTag("elephant-01", { voi: data.pins.voi!.nfc! })?.id).toBe("voi");
  });

  it("ignores unreadable admin data instead of throwing", () => {
    expect(readAdminMap({ getItem: () => "{not json" })).toEqual(EMPTY_ADMIN_MAP);
    expect(readAdminMap({ getItem: () => JSON.stringify({ calibration: { anchors: [] } }) })).toEqual(EMPTY_ADMIN_MAP);
    expect(readAdminMap(null)).toEqual(EMPTY_ADMIN_MAP);
  });

  it("sends Finish to the Wrapped page, which exists", () => {
    expect(WRAPPED_PATH).toBe("/wrapped");
    expect(existsSync(join(process.cwd(), "src/app/(offday)/wrapped/page.tsx"))).toBe(true);
    expect(existsSync(join(process.cwd(), "src/app/(offday)/page.tsx"))).toBe(true);
    const app = readFileSync(join(process.cwd(), "src/components/offday/offday-app.tsx"), "utf8");
    expect(app).toContain("router.push(`${base}${WRAPPED_PATH}`)");
  });

  it("has a single walking graph, and Wrapped routes over it", () => {
    expect(existsSync(join(process.cwd(), "src/features/offday/wrapped/walk-graph.ts"))).toBe(false);
    const route = readFileSync(join(process.cwd(), "src/features/offday/wrapped/route.ts"), "utf8");
    expect(route).toContain('@/data/offday/path-graph');
    expect(shortestPath("cong-a", PATH_GRAPH.animalSnap.voi!.attach)?.dist).toBeGreaterThan(50);
  });
});
