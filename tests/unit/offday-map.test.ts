import { describe, expect, it } from "vitest";
import { getAnimal } from "@/data/offday/animals";
import { PATH_GRAPH } from "@/data/offday/path-graph";
import { fitAffine, latLngToPercent, parseAdminMap } from "@/lib/offday/calibration";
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
    expect(animalForTag("https://taptap.example/offday?tag=sutu")?.id).toBe("sutu");
    expect(animalForTag("nope")).toBeUndefined();
    expect(animalForTag("gate-lion", { sutu: "gate-lion" })?.id).toBe("sutu");
  });

  it("fits an affine lat/lng onto map percent from part 3 anchors", () => {
    const affine = fitAffine([
      { lat: 10, lng: 106, x: 0, y: 0 },
      { lat: 11, lng: 106, x: 100, y: 0 },
      { lat: 10, lng: 107, x: 0, y: 100 },
    ]);
    expect(affine).not.toBeNull();
    const mid = latLngToPercent(affine!, 10.5, 106.5);
    expect(mid.x).toBeCloseTo(50, 4);
    expect(mid.y).toBeCloseTo(50, 4);
    const parsed = parseAdminMap({
      calibration: {
        anchors: [
          { lat: 10, lng: 106, x: 0, y: 100 },
          { lat: 12, lng: 106, x: 0, y: 0 },
          { lat: 10, lng: 108, x: 100, y: 100 },
        ],
      },
      enclosures: [{ id: "voi", nfc: "voi", lat: 10.78, lng: 106.7 }],
    });
    expect(parsed.affine).not.toBeNull();
    expect(parsed.pins.voi?.nfc).toBe("voi");
  });
});
