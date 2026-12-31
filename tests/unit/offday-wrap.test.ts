import { describe, expect, it } from "vitest";
import { ANIMALS, EGGS } from "@/data/offday/animals";
import { wrapLine } from "@/data/offday/wrap-copy";
import { FRAME_STEP, LOOP_S, PICK_X, SLIDE_W, countUp, framesOn, mixRoll, planWrap } from "@/features/offday/carousel/plan";
import { boil } from "@/lib/offday/canvas-kit";
import { liveFrame, type LivePhoto } from "@/lib/offday/live-photo";
import { TEMPLATE_IDS, templateFor } from "@/lib/offday/templates";

describe("wrap plan", () => {
  it("has a cover, one to three photo slides, and a finish", () => {
    expect([1, 2, 3, 5, 12].map((n) => planWrap(ANIMALS.slice(0, n).map((a) => a.id)).slides)).toEqual([3, 4, 5, 5, 5]);
  });

  it("keeps every station once, in visit order, even with all 18 spots", () => {
    const all = [...ANIMALS, ...EGGS].map((spot) => spot.id);
    const plan = planWrap(all);
    expect(plan.mids.flat()).toEqual(all);
    expect(Math.max(...plan.mids.map((ids) => ids.length))).toBeLessThanOrEqual(6);
    expect(planWrap(["voi", "huou", "ngua", "hama"]).mids).toEqual([["voi", "huou"], ["ngua"], ["hama"]]);
  });
});

describe("wrap film", () => {
  it("shows the same frames on both sides of every join, and covers each row", () => {
    for (const slides of [3, 4, 5]) {
      for (let i = 0; i < slides; i++) {
        const here = framesOn(i, slides, 9);
        for (let row = 0; row < 4; row++) {
          const xs = here.filter((f) => f.row === row).map((f) => f.x);
          expect(xs[0]).toBeLessThanOrEqual(i * SLIDE_W);
          expect(xs[xs.length - 1]! + FRAME_STEP).toBeGreaterThanOrEqual((i + 1) * SLIDE_W);
        }
        if (i === slides - 1) continue;
        const join = (i + 1) * SLIDE_W;
        const across = (f: { x: number }) => f.x < join && f.x + FRAME_STEP > join;
        expect(here.filter(across)).toEqual(framesOn(i + 1, slides, 9).filter(across));
      }
      expect(framesOn(slides - 1, slides, 9).some((f) => f.row === 0 && f.x === (slides - 1) * SLIDE_W + PICK_X)).toBe(true);
    }
  });

  it("fills a short visit with drawings and leaves a long one alone", () => {
    const drawings = [1, 2, 3, 4, 5, 6, 7, 8];
    const one = mixRoll([100], drawings);
    expect(one).toHaveLength(9);
    expect(one).toContain(100);
    expect(mixRoll([100, 101, 102, 103, 104], drawings).filter((n) => n >= 100)).toEqual([100, 101, 102, 103, 104]);
    const many = Array.from({ length: 12 }, (_, i) => 100 + i);
    expect(mixRoll(many, drawings)).toEqual(many);
  });
});

describe("wrap loop", () => {
  const pic = (w: number) => ({ el: {} as CanvasImageSource, w, h: 1 });
  const live: LivePhoto = { photos: [pic(99)], burst: [1, 2, 3, 4].map(pic) };

  it("starts and ends on the real numbers and the real photo", () => {
    expect(countUp(0)).toBe(1);
    expect(countUp(0.5)).toBe(0);
    expect(countUp(LOOP_S - 0.01)).toBe(1);
    expect(liveFrame(live, 0)?.w).toBe(99);
    expect(liveFrame(live, 1.2)?.w).toBe(4);
    expect(liveFrame(live, 2.1)?.w).toBe(1);
    expect(boil(LOOP_S)).toBe(boil(0));
  });

  it("flips through a photobooth strip and holds a photo with no burst", () => {
    const strip: LivePhoto = { photos: [1, 2, 3, 4].map(pic), burst: [] };
    expect([0, 0.5, 1, 1.5, 2].map((t) => liveFrame(strip, t)?.w)).toEqual([1, 2, 3, 4, 1]);
    expect(liveFrame({ photos: [pic(7)], burst: [] }, 2)?.w).toBe(7);
  });
});

describe("photo templates", () => {
  it("opens one template per station, all three in use, with a line of copy for each spot", () => {
    expect(new Set(ANIMALS.map((a) => templateFor(a.id)))).toEqual(new Set(TEMPLATE_IDS));
    for (const spot of [...ANIMALS, ...EGGS]) {
      expect(TEMPLATE_IDS).toContain(templateFor(spot.id));
      for (const lang of ["vi", "en"] as const) expect(wrapLine(spot.id)[lang].split("\n")).toHaveLength(2);
    }
  });
});
