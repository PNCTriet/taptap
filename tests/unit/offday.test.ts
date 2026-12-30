import { describe, expect, it, vi } from "vitest";
import { ANIMALS, FIRST_ANIMAL, FREE_GUIDE_IDS, STOCK_GUIDE_IDS, STOCK_GUIDES_ENABLED, TITLES, getAnimal } from "@/data/offday/animals";
import { BLANK_PNG, PHOTO_FILTERS, formatClock, getPhotoFilter, hasInk, isBlankDrawing, strokeToPath, strokesHitAt } from "@/lib/offday/drawing";
import { cellPosition, pickMotion } from "@/lib/offday/map";
import { STORAGE_KEY, emptyState, parseState, saveState, withDrawing, type OffdayDrawing } from "@/lib/offday/state";
import { DOODLE_SRC } from "@/data/offday/doodles";

const d = (createdAt = "2026-11-28T03:00:00.000Z"): OffdayDrawing => ({
  dataUrl: "data:image/png;base64,AAAA",
  durationSec: 12,
  autoSubmit: false,
  createdAt,
});

describe("Off Day shared animals contract", () => {
  it("lists the 12 doodle enclosures and drops animals that left the zoo", () => {
    expect(ANIMALS).toHaveLength(12);
    expect(ANIMALS.map((a) => a.id)).toEqual([
      "huou", "voi", "tegiac", "ngua", "dadieu", "hama", "vuontrang", "gaumeo", "nai", "linhduong", "kyda", "nhim",
    ]);
    for (const a of ANIMALS) {
      expect(a.name.en && a.name.vi && a.fact.en && a.fact.vi && a.emoji).toBeTruthy();
      expect(a.cell.x).toBeGreaterThanOrEqual(0);
      expect(a.cell.x).toBeLessThanOrEqual(100);
      expect(a.cell.y).toBeGreaterThanOrEqual(0);
      expect(a.cell.y).toBeLessThanOrEqual(100);
    }
    expect(FIRST_ANIMAL).toBe("huou");
    expect(getAnimal(" Huou ")?.id).toBe("huou");
    expect(getAnimal("capybara")).toBeUndefined();
    expect(getAnimal("sutu")).toBeUndefined();
    expect(getAnimal("gau")).toBeUndefined();
    expect(getAnimal("gaumeo")?.placeholder).toBe(true);
    expect(getAnimal("vuontrang")?.cell).toMatchObject({ x: 49.577, y: 48.226 });
    expect(TITLES.FAST_AVG_SEC).toBe(25);
    expect(TITLES.SLOW_AVG_SEC).toBe(50);
    expect([TITLES.FAST.id, TITLES.SLOW.id, TITLES.ALL.id]).toEqual(["fast", "slow", "all"]);
    expect([...FREE_GUIDE_IDS]).toEqual([]);
  });

  it("ships in-house hint outlines and keeps Colourbox stock paths out by default", () => {
    expect(STOCK_GUIDES_ENABLED).toBe(false);
    expect([...STOCK_GUIDE_IDS].sort()).toEqual(["dadieu", "hama", "huou", "ngua", "tegiac", "voi"]);
    for (const id of STOCK_GUIDE_IDS) {
      expect(getAnimal(id)?.guidePaths).toEqual([]);
    }
    // Distinctive lion path from the Colourbox pack must not be in the module graph.
    expect(JSON.stringify(ANIMALS)).not.toContain("M 52 224 C 40 210 52 186 90 180");
  });
});

describe("Off Day state contract", () => {
  it("uses the shared key and the demo-v5 shape", () => {
    expect(STORAGE_KEY).toBe("taptap_offday_v1");
    expect(emptyState()).toEqual({ user: null, drawings: {}, order: [], visited: {}, onboarded: false });
    expect(parseState(null)).toEqual(emptyState());
    expect(parseState("{oops")).toEqual(emptyState());
  });

  it("adds drawings, keeps first order slot on re-draw, marks visited, drops unknown ids", () => {
    let s = withDrawing(emptyState(), "huou", d());
    s = withDrawing(s, "voi", d());
    s = withDrawing(s, "huou", d("2026-11-28T04:00:00.000Z"));
    expect(s.order).toEqual(["huou", "voi"]);
    expect(s.visited.huou).toBe("2026-11-28T04:00:00.000Z");
    const raw = JSON.stringify({
      ...s,
      user: { name: "A", email: "a@x" },
      drawings: { ...s.drawings, dragon: d(), capybara: d(), sutu: d(), gau: d() },
      order: [...s.order, "dragon", "capybara", "sutu", "gau"],
    });
    const parsed = parseState(raw);
    expect(parsed.order).toEqual(["huou", "voi"]);
    expect(parsed.drawings.dragon).toBeUndefined();
    expect(parsed.drawings.capybara).toBeUndefined();
    expect(parsed.drawings.sutu).toBeUndefined();
    expect(parsed.drawings.gau).toBeUndefined();
    expect(parsed.user).toEqual({ name: "A", email: "a@x" });
  });

  it("stores a filtered photo once and reads it back as both pictures", () => {
    let raw = "";
    vi.stubGlobal("window", { localStorage: { setItem: (_: string, value: string) => (raw = value) } });
    const photo = `data:image/jpeg;base64,${"A".repeat(400)}`;
    const s = withDrawing(emptyState(), "huou", { ...d(), dataUrl: photo, photoDataUrl: photo });
    expect(saveState(s)).toBe(true);
    vi.unstubAllGlobals();
    expect(raw.split(photo)).toHaveLength(2);
    expect(parseState(raw).drawings.huou).toMatchObject({ dataUrl: photo, photoDataUrl: photo });
  });

  it("keeps going when localStorage refuses the save", () => {
    const previous = globalThis.window;
    Object.assign(globalThis, {
      window: {
        localStorage: {
          setItem() {
            throw new DOMException("quota", "QuotaExceededError");
          },
        },
      },
    });
    expect(saveState(emptyState())).toBe(false);
    globalThis.window = previous;
  });
});

describe("Off Day doodles", () => {
  it("only doodles real enclosures, one per animal", () => {
    for (const id of Object.keys(DOODLE_SRC)) expect(getAnimal(id)?.id).toBe(id);
    expect(Object.keys(DOODLE_SRC)).toHaveLength(12);
  });
});

describe("Off Day drawing + map helpers", () => {
  it("builds stroke paths and erases by stroke", () => {
    expect(strokeToPath({ points: [] })).toBe("");
    expect(strokeToPath({ points: [[0, 0], [0.5, 0.5], [1, 0]] })).toContain("Q");
    const strokes = [{ points: [[0.1, 0.1], [0.9, 0.1]] as [number, number][] }, { points: [[0.1, 0.8], [0.9, 0.8]] as [number, number][] }];
    expect(strokesHitAt(strokes, [0.5, 0.12], 0.03)).toEqual([0]);
    expect(strokesHitAt(strokes, [0.5, 0.5], 0.03)).toEqual([]);
    expect(hasInk([{ points: [[0, 0]] }])).toBe(false);
    expect(hasInk(strokes)).toBe(true);
  });

  it("formats the timer and detects blank drawings", () => {
    expect(formatClock(60)).toBe("1:00");
    expect(formatClock(9.2)).toBe("0:10");
    expect(formatClock(-3)).toBe("0:00");
    expect(isBlankDrawing(BLANK_PNG)).toBe(true);
    expect(isBlankDrawing("data:image/png;base64,AAAA")).toBe(false);
  });

  it("places cells at Thư's v7 map slots and picks a stable motion", () => {
    const antelope = cellPosition(getAnimal("linhduong")!);
    expect(antelope).toEqual({ x: 12.172, y: 49.24 });
    expect(["bob", "sway", "bounce"]).toContain(pickMotion("huou"));
    expect(pickMotion("huou")).toBe(pickMotion("huou"));
  });

  it("provides modern & outdoor photo filters and preserves photo metadata in state", () => {
    expect(PHOTO_FILTERS.length).toBeGreaterThanOrEqual(10);
    expect(getPhotoFilter("unknown").id).toBe("original");
    for (const id of ["daylight", "picnic", "safari", "breeze"] as const) {
      const f = getPhotoFilter(id);
      expect(f.id).toBe(id);
      expect(f.gamma ?? 1).toBeGreaterThan(1);
      expect(f.previewCss).toBeTruthy();
    }
    const strokes = [
      { points: [[0.2, 0.2], [0.8, 0.2]] as [number, number][], color: "#ffffff" as const },
      { points: [[0.2, 0.4], [0.8, 0.4]] as [number, number][], color: "#111111" as const },
    ];
    expect(strokesHitAt(strokes, [0.5, 0.21], 0.03)).toEqual([0]);

    const raw = JSON.stringify({
      ...emptyState(),
      drawings: {
        voi: {
          ...d(),
          photoDataUrl: "data:image/jpeg;base64,BBBB",
          filterId: "daylight",
          frame: true,
        },
      },
      order: ["voi"],
    });
    const parsed = parseState(raw);
    expect(parsed.drawings.voi?.photoDataUrl).toBe("data:image/jpeg;base64,BBBB");
    expect(parsed.drawings.voi?.filterId).toBe("daylight");
    expect(parsed.drawings.voi?.frame).toBe(true);
  });
});
