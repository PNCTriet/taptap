import { describe, expect, it } from "vitest";
import { ANIMALS, FIRST_ANIMAL, FREE_GUIDE_IDS, STOCK_GUIDE_IDS, STOCK_GUIDES_ENABLED, TITLES, getAnimal } from "@/data/offday/animals";
import { BLANK_PNG, containBox, formatClock, hasInk, isBlankDrawing, strokeToPath, strokesHitAt } from "@/lib/offday/drawing";
import { cellPosition, enclosurePadPath, pickMotion } from "@/lib/offday/map";
import { STORAGE_KEY, emptyState, parseState, saveState, withDrawing, type OffdayDrawing } from "@/lib/offday/state";
import { DOODLE_SRC, STORY_PAGES, parseStory, storyCopy, storyOnMap } from "@/lib/offday/story";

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
    expect(getAnimal("vuontrang")?.cell).toMatchObject({ x: 90, y: 48 });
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

describe("Midnight Zoo story beats", () => {
  it("keeps the scripted labels and only doodles real enclosures", () => {
    for (const id of Object.keys(DOODLE_SRC)) expect(getAnimal(id)?.id).toBe(id);
    expect(STORY_PAGES.guide.button).toEqual({ en: "Start drawing", vi: "Bắt đầu vẽ" });
    expect(STORY_PAGES.badge.copy.en).toBe("You are the Zoo Lightbringer!");
    expect(storyCopy("directions", 4).vi).toBe("Còn 4 chuồng đang tối. Đi tiếp nào!");
    expect(storyCopy("home", 0, { en: "Elephant", vi: "Voi" }).en).toBe("Your drawing glows. Elephant is home!");
    expect(storyOnMap(3, parseStory(null))).toBe("m3");
    expect(storyOnMap(2, parseStory(null))).toBeNull();
    expect(storyOnMap(12, parseStory(JSON.stringify({ m3: true, m6: true, m9: true })))).toBe("lights");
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

  it("fits a photo inside the frame without stretching it", () => {
    const wide = containBox(100, 200, 1000, 500);
    expect(wide.w / wide.h).toBeCloseTo(2);
    expect(wide.w).toBeCloseTo(100);
    expect(wide.y).toBeCloseTo(75);
    const tall = containBox(200, 100, 100, 400);
    expect(tall.h / tall.w).toBeCloseTo(4);
    expect(tall.h).toBeCloseTo(100);
    expect(tall.x).toBeCloseTo(87.5);
  });

  it("keeps cells off the map edges and is deterministic like demo-v5", () => {
    const antelope = cellPosition(getAnimal("linhduong")!);
    expect(antelope.x).toBe(16.5);
    expect(enclosurePadPath(4)).toBe(enclosurePadPath(4));
    expect(enclosurePadPath(4)).toMatch(/^M.* Z$/);
    expect(["bob", "sway", "bounce"]).toContain(pickMotion("huou"));
  });
});
