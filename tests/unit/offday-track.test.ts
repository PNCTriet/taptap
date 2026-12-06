import { describe, expect, it } from "vitest";
import { addFix, emptyTrack, haversine, paceLabel, parseTrack, trackSegments, trackStats, type OffdayTrack } from "@/lib/offday/track";
import { computeTour, trackOnMap } from "@/features/offday/wrapped/tour";
import { fitAffine } from "@/features/offday/admin/affine";
import { applyCalibration, calibrationFixCount, createEmptyAdminMap, parseAdminMapJson } from "@/features/offday/admin/schema";
import { emptyState } from "@/lib/offday/state";

const T0 = 1_765_000_000_000;
/** ~11 m per 0.0001° of latitude at Saigon. */
function walk(n: number, stepDeg = 0.0001, everyMs = 10_000): OffdayTrack {
  let track = emptyTrack(T0);
  for (let i = 0; i < n; i++) track = addFix(track, { lat: 10.787 + i * stepDeg, lng: 106.705, t: T0 + i * everyMs, acc: 8 });
  return track;
}

describe("Off Day GPS track", () => {
  it("adds walking fixes and sums the distance", () => {
    const track = walk(11);
    expect(track.points).toHaveLength(11);
    const stats = trackStats(track);
    expect(stats.distanceMeters).toBeGreaterThan(105);
    expect(stats.distanceMeters).toBeLessThan(118);
    expect(stats.elapsedSec).toBe(100);
    expect(stats.movingSec).toBe(100);
    expect(stats.paceSecPerKm).not.toBeNull();
    expect(paceLabel(stats.paceSecPerKm)).toMatch(/^\d+:\d\d \/km$/);
  });

  it("does not count the jump from home to the zoo after a GPS gap", () => {
    const zoo = walk(11);
    const withHome: OffdayTrack = { ...zoo, points: [{ lat: 10.85, lng: 106.77, t: T0 - 3600_000, acc: 10 }, ...zoo.points] };
    expect(trackStats(withHome).distanceMeters).toBeCloseTo(trackStats(zoo).distanceMeters, 5);
  });

  it("drops inaccurate fixes, jitter while standing, and GPS jumps", () => {
    let track = walk(2);
    const n = track.points.length;
    track = addFix(track, { lat: 10.7871, lng: 106.705, t: T0 + 30_000, acc: 200 }); // inaccurate
    track = addFix(track, { lat: 10.78711, lng: 106.705, t: T0 + 12_000, acc: 6 }); // 1 m, 2 s later
    track = addFix(track, { lat: 10.797, lng: 106.705, t: T0 + 20_000, acc: 6 }); // 1 km in 10 s
    expect(track.points).toHaveLength(n);
  });

  it("splits the trail where the phone slept and the visitor moved far", () => {
    let track = walk(3);
    track = addFix(track, { lat: 10.79, lng: 106.705, t: T0 + 20_000 + 10 * 60_000, acc: 6 });
    expect(trackSegments(track)).toHaveLength(2);
    // The sleep gap is not moving time.
    expect(trackStats(track).movingSec).toBe(20);
  });

  it("parses stored tracks defensively", () => {
    expect(parseTrack("nope")).toBeNull();
    const parsed = parseTrack(JSON.stringify({ startedAt: T0, finishedAt: null, points: [{ lat: 1, lng: 2, t: 3, acc: 4 }, { lat: "x" }] }));
    expect(parsed?.points).toHaveLength(1);
    expect(haversine({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeGreaterThan(111_000);
  });

  it("uses the real walk in the recap when there is one", () => {
    const state = emptyState();
    const graph = computeTour(state);
    expect(graph.source).toBe("graph");
    const affine = fitAffine([
      { lat: 10.787, lng: 106.705, mapX: 10, mapY: 90 },
      { lat: 10.79, lng: 106.705, mapX: 10, mapY: 10 },
      { lat: 10.787, lng: 106.709, mapX: 90, mapY: 90 },
    ]);
    const track = walk(11);
    const tour = computeTour(state, { track, affine });
    expect(tour.source).toBe("gps");
    expect(tour.distanceMeters).toBeCloseTo(trackStats(track).distanceMeters, 5);
    expect(tour.seconds).toBe(100);
    expect(tour.route.length).toBe(11);
    expect(trackOnMap(track, null)).toBeNull();
  });
});

describe("Off Day admin map: field data", () => {
  it("reads older documents without NFC photos or notes", () => {
    const doc = createEmptyAdminMap();
    const old = JSON.parse(JSON.stringify(doc));
    for (const enclosure of old.enclosures) {
      delete enclosure.nfcPhotoUrl;
      delete enclosure.nfcNote;
    }
    const parsed = parseAdminMapJson(old);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.document.enclosures[0]!.nfcPhotoUrl).toBe("");
  });

  it("fits the map from enclosure GPS alone", () => {
    const doc = createEmptyAdminMap();
    const coords = [
      [10.787, 106.705],
      [10.79, 106.7052],
      [10.7875, 106.709],
    ] as const;
    coords.forEach(([lat, lng], i) => {
      doc.enclosures[i] = { ...doc.enclosures[i]!, lat, lng };
    });
    const fitted = applyCalibration(doc);
    expect(calibrationFixCount(fitted)).toBe(3);
    expect(fitted.calibration.transform).not.toBeNull();
  });
});
