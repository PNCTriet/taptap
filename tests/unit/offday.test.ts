import { describe, expect, it } from "vitest";
import { findOffDayAnimal, OFFDAY_ANIMALS } from "@/features/offday/animals";
import { formatClock, hasInk, inkViewBox, strokeToPath, strokesHitAt, type Drawing } from "@/features/offday/drawing";
import { createOffDayState, OFFDAY_STORAGE_KEY, parseOffDayState, saveDrawing } from "@/features/offday/storage";

const drawing = (animalId: string, points: [number, number][] = [[0.2, 0.2], [0.6, 0.4]]): Drawing => ({
  animalId,
  strokes: [{ points }],
  seconds: 12,
  autoSubmitted: false,
  createdAt: "2026-11-28T03:00:00.000Z",
});

describe("Off Day animals", () => {
  it("has the 15 v5 enclosures with EN and VI copy", () => {
    expect(OFFDAY_ANIMALS).toHaveLength(15);
    expect(new Set(OFFDAY_ANIMALS.map((a) => a.id)).size).toBe(15);
    for (const a of OFFDAY_ANIMALS) {
      expect(a.name.en && a.name.vi && a.fact.en && a.fact.vi).toBeTruthy();
    }
    expect(findOffDayAnimal("sutu")?.memorial).toBe(true);
    expect(findOffDayAnimal(" Capybara ")?.id).toBe("capybara");
    expect(findOffDayAnimal("unknown")).toBeUndefined();
  });

  it("only ships hint outlines for in-house icons", () => {
    const withGuide = OFFDAY_ANIMALS.filter((a) => a.guide).map((a) => a.id).sort();
    expect(withGuide).toEqual(["capybara", "cong", "meerkat", "vuon"]);
  });
});

describe("Off Day drawing model", () => {
  it("builds paths and a dot for single taps", () => {
    expect(strokeToPath({ points: [] })).toBe("");
    expect(strokeToPath({ points: [[0.5, 0.5]] })).toMatch(/^M0.5 0.5L/);
    expect(strokeToPath({ points: [[0, 0], [0.5, 0.5], [1, 0]] })).toContain("Q");
  });

  it("stroke eraser hits strokes near the pointer only", () => {
    const strokes = [{ points: [[0.1, 0.1], [0.9, 0.1]] as [number, number][] }, { points: [[0.1, 0.8], [0.9, 0.8]] as [number, number][] }];
    expect(strokesHitAt(strokes, [0.5, 0.12], 0.03)).toEqual([0]);
    expect(strokesHitAt(strokes, [0.5, 0.5], 0.03)).toEqual([]);
  });

  it("crops the view box to the ink", () => {
    expect(inkViewBox([])).toBe("0 0 1 1");
    const [x, y, w, h] = inkViewBox([{ points: [[0.2, 0.3], [0.8, 0.5]] }]).split(" ").map(Number);
    expect(w).toBe(h);
    expect(x).toBeLessThan(0.2);
    expect(y).toBeLessThan(0.3);
  });

  it("formats the timer and detects empty drawings", () => {
    expect(formatClock(60)).toBe("1:00");
    expect(formatClock(9.2)).toBe("0:10");
    expect(formatClock(-3)).toBe("0:00");
    expect(hasInk({ strokes: [] })).toBe(false);
    expect(hasInk(drawing("voi"))).toBe(true);
  });
});

describe("Off Day local storage", () => {
  it("uses a namespaced key and survives bad input", () => {
    expect(OFFDAY_STORAGE_KEY).toBe("offday:v1");
    expect(parseOffDayState(null)).toEqual(createOffDayState());
    expect(parseOffDayState("{oops")).toEqual(createOffDayState());
    expect(parseOffDayState(JSON.stringify({ version: 2 }))).toEqual(createOffDayState());
  });

  it("keeps draw order, re-draws move to the end, unknown animals are dropped", () => {
    let s = createOffDayState();
    s = saveDrawing(s, drawing("capybara"));
    s = saveDrawing(s, drawing("voi"));
    s = saveDrawing(s, drawing("capybara"));
    expect(s.order).toEqual(["voi", "capybara"]);
    const raw = JSON.stringify({ ...s, drawings: { ...s.drawings, dragon: drawing("dragon") }, order: [...s.order, "dragon"] });
    const parsed = parseOffDayState(raw);
    expect(parsed.order).toEqual(["voi", "capybara"]);
    expect(parsed.drawings.dragon).toBeUndefined();
  });
});
