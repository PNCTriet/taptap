import { describe, expect, it } from "vitest";
import { ANIMALS, EGGS } from "@/data/offday/animals";
import { wrapLine } from "@/data/offday/wrap-copy";
import { LOOP_S, countUp, planWrap } from "@/features/offday/carousel/plan";
import { boil } from "@/lib/offday/canvas-kit";
import { liveFrame, type LivePhoto } from "@/lib/offday/live-photo";
import { dropStrays } from "@/lib/offday/person-segment";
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

  it("puts only visited animals on the joins, and none when only hidden spots were found", () => {
    const plan = planWrap(["voi", "huou", "ngua"]);
    expect(plan.seams).toHaveLength(plan.slides - 1);
    expect(plan.seams.map((s) => s?.id)).toEqual(["voi", "huou", "ngua", "voi"]);
    expect(plan.seams[3]?.drawn).toBe(true);
    expect(planWrap(["mimi"]).seams).toEqual([null, null]);
    const many = planWrap(ANIMALS.map((a) => a.id)).seams.map((s) => s!.id);
    expect(new Set(many).size).toBe(4);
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

describe("person cut-out", () => {
  // One letter per pixel: H head, b body, . empty.
  const clean = (rows: string[]) => {
    const w = rows[0]!.length;
    const text = rows.join("");
    const data = new Uint8ClampedArray(text.length * 4);
    [...text].forEach((c, i) => (data[i * 4 + 3] = c === "." ? 0 : 255));
    dropStrays(data, w, rows.length, (i) => text[i] === "H");
    return rows.map((row, y) => [...row].map((c, x) => (data[(y * w + x) * 4 + 3] ? c : ".")).join(""));
  };

  it("drops a passer-by cut off by the edge of the photo", () => {
    expect(clean(["bb......", "bb..HH..", "b..bbbb.", "...bbbb."])).toEqual(["........", "....HH..", "...bbbb.", "...bbbb."]);
  });

  it("keeps the visitor when no head shows anywhere, and a loose hand away from the edge", () => {
    expect(clean(["bb......", "bb......"])).toEqual(["bb......", "bb......"]);
    const hand = ["........", ".b.HH...", ".b.bbb..", "...bbb.."];
    expect(clean(hand)).toEqual(hand);
  });
});
