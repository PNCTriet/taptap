import { describe, expect, it } from "vitest";
import { ANIMALS, FIRST_ANIMAL, FREE_GUIDE_IDS, TITLES, getAnimal } from "@/data/offday/animals";
import { emptyState, type OffdayDrawing, type OffdayState } from "@/lib/offday/state";
import { hintPaths } from "@/features/offday/wrapped/hints";
import { routeBetween } from "@/features/offday/wrapped/route";
import { computeTour, formatKm, titlesFor } from "@/features/offday/wrapped/tour";

function drawing(durationSec: number, autoSubmit = false): OffdayDrawing {
  return {
    dataUrl: "data:image/png;base64,xx",
    durationSec,
    autoSubmit,
    createdAt: "2026-11-15T02:00:00.000Z",
  };
}

function withDrawings(entries: Array<[string, OffdayDrawing]>): OffdayState {
  const state = emptyState();
  for (const [id, item] of entries) {
    state.drawings[id] = item;
    state.order.push(id);
  }
  return state;
}

describe("Off Day Wrapped", () => {
  it("uses the shared fifteen enclosures and the free hint set", () => {
    expect(ANIMALS).toHaveLength(15);
    expect(FIRST_ANIMAL).toBe("capybara");
    expect(TITLES.FAST_AVG_SEC).toBe(25);
    expect(TITLES.FAST.name.vi).toBe("Vị thần tốc độ");
    expect([...FREE_GUIDE_IDS]).toEqual(["capybara", "cong", "meerkat", "vuon"]);
  });

  it("hides stock hint art and draws nothing when guide paths are missing", () => {
    const lion = getAnimal("sutu");
    const capybara = getAnimal("capybara");
    expect(lion && hintPaths(lion)).toEqual([]);
    expect(capybara && hintPaths(capybara).length).toBeGreaterThan(0);
    expect(hintPaths({ ...capybara!, guidePaths: [] })).toEqual([]);
  });

  it("routes from the gate to the capybara enclosure", () => {
    const leg = routeBetween("cong-a", "capybara");
    expect(leg).not.toBeNull();
    expect(leg!.dist).toBeGreaterThan(0);
    expect(leg!.path.length).toBeGreaterThan(2);
  });

  it("names a fast hand when every drawing is under 25 seconds", () => {
    const state = withDrawings([
      ["capybara", drawing(18)],
      ["voi", drawing(20)],
      ["sutu", drawing(16)],
    ]);
    const tour = computeTour(state);
    expect(tour.titles.map((title) => title.id)).toEqual(["fast"]);
    expect(tour.order).toEqual(["capybara", "voi", "sutu"]);
    expect(tour.distanceMeters).toBeGreaterThan(100);
    expect(tour.steps).toBe(Math.round(tour.distanceMeters / 0.75));
    expect(tour.route.length).toBeGreaterThan(4);
  });

  it("names a careful hand when a drawing is auto-submitted", () => {
    const titled = titlesFor(withDrawings([["capybara", drawing(10, true)]]));
    expect(titled.titles.map((title) => title.id)).toEqual(["slow"]);
  });

  it("stacks the full-zoo title when all fifteen are drawn quickly", () => {
    const state = withDrawings(ANIMALS.map((animal) => [animal.id, drawing(12)]));
    expect(titlesFor(state).titles.map((title) => title.id)).toEqual(["fast", "all"]);
  });

  it("falls back to the explorer title for an empty day", () => {
    expect(titlesFor(emptyState()).titles.map((title) => title.id)).toEqual(["explorer"]);
  });

  it("formats kilometres for both languages", () => {
    expect(formatKm(2310, "en")).toBe("2.31 km");
    expect(formatKm(2310, "vi")).toBe("2,31 km");
  });
});
