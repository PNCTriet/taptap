import { describe, expect, it } from "vitest";
import { FLOWER_LAYOUT, FRAMES } from "@/data/offday/nhi-art";
import { badgeGreeting, kmLabel, spokenDuration } from "@/features/offday/wrapped/paint";
import { NHI_FILTERS, countFor, layoutOverlay, pickerIdFor, rollFilter } from "@/lib/offday/nhi-filters";
import { resultMessage } from "@/lib/offday/result-message";

describe("Nhi's filters", () => {
  it("offers the four filters of the design", () => {
    expect(NHI_FILTERS.map((f) => f.id)).toEqual(["flower", "polaroid", "animal-frame", "split-caption"]);
  });

  it("keeps the design in the middle of the slider", () => {
    expect([0, 0.5, 1].map((v) => countFor(v, 4, 11, 16))).toEqual([4, 11, 16]);
    const design = layoutOverlay("flower", 0.5, 0);
    expect(design).toHaveLength(FLOWER_LAYOUT.length);
    for (const item of design) expect(FLOWER_LAYOUT.some(([, x, y]) => x === item.x && y === item.y)).toBe(true);
  });

  it("rolls the same layout for the same seed, inside the frame, off the person", () => {
    const a = layoutOverlay("heart", 1, 42);
    expect(layoutOverlay("heart", 1, 42)).toEqual(a);
    for (const item of a) {
      expect(item.x).toBeGreaterThan(0);
      expect(item.x).toBeLessThan(FRAMES.photo.w);
      expect(item.y).toBeLessThan(FRAMES.photo.h);
    }
    const open = layoutOverlay("flower", 1, 0, (nx) => nx > 0.3 && nx < 0.7);
    expect(open.every((i) => i.x / FRAMES.photo.w <= 0.3 || i.x / FRAMES.photo.w >= 0.7)).toBe(true);
  });

  it("always changes filter on a dice roll", () => {
    for (let i = 0; i < 40; i++) expect(pickerIdFor(rollFilter("flower").filterId)).not.toBe("flower");
  });
});

describe("result and recap text", () => {
  it("cheers the first stop, counts down, and closes the last one", () => {
    expect(resultMessage(1, 12, "Nai vàng")[0]).toBe("Đã hoàn thành chặng đầu tiên,");
    expect(resultMessage(9, 12, "Rắn")[1]).toBe("còn 03 chuồng nữa thôi!");
    expect(resultMessage(12, 12, "Hươu cao cổ")).toEqual(["Hoàn thành chuồng hươu cao cổ,", "cố lên về đích rồi!"]);
  });

  it("writes distance and time the way the design does", () => {
    expect(kmLabel(6700)).toBe("6.7km");
    expect([0, 45 * 60, 58 * 60, 92 * 60, 7689].map(spokenDuration)).toEqual(["1 phút", "45 phút", "1 tiếng", "1 tiếng rưỡi", "2 tiếng"]);
    expect(badgeGreeting("Nhi")).toBe("Nhi ơi, bạn là");
  });
});
