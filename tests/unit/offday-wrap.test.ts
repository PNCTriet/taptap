import { describe, expect, it } from "vitest";
import { ANIMALS, EGGS, getSpot } from "@/data/offday/animals";
import { WRAP_CLUES, WRAP_FINALISTS, WRAP_LINES, WRAP_RESULTS } from "@/data/offday/wrap-lines";
import { goalText, justOpened } from "@/data/offday/milestones";
import { LOOP_S, planWrap, stackOf } from "@/features/offday/carousel/plan";
import { FILMS, RARE_FILM, developPixels, filmOf, skinness, toneCurve } from "@/lib/offday/film";
import { landed, undeveloped, written } from "@/lib/offday/instax";
import { liveFrame, type LivePhoto } from "@/lib/offday/live-photo";
import { emptyState, type OffdayState } from "@/lib/offday/state";
import { TEMPLATE_IDS, templateFor } from "@/lib/offday/templates";
import { fitOwn, newNotes, parseNotes, withOwn, type WrapNotes } from "@/lib/offday/wrap-notes";
import { captionSpot, chooseWords, clueSpot, isStopLine, linesFor, nextLine, pickFinalists, wrapFacts, wrapSpots } from "@/lib/offday/wrap-words";

const ids = [...ANIMALS, ...EGGS].map((spot) => spot.id);

/** A visit on `day`, one photo at each [station, time]. */
function visit(stops: [string, string][], day = "2027-01-03"): OffdayState {
  return {
    ...emptyState(),
    drawings: Object.fromEntries(stops.map(([id, at]) => [id, { dataUrl: "data:,", durationSec: 1, autoSubmit: false, createdAt: new Date(`${day}T${at}:00`).toISOString() }])),
    order: stops.map(([id]) => id),
  };
}
const notes = (more: Partial<WrapNotes> = {}): WrapNotes => ({ ...newNotes(), seed: 7, ...more });
const NO_GPS = { km: null, startedAt: null };
const words = (state: OffdayState, own = notes(), locale: "vi" | "en" = "vi", walk: { km: number | null; startedAt: number | null } = NO_GPS) =>
  chooseWords(wrapSpots(state.order, planWrap(state.order).mids.length), wrapFacts(state, own, walk), own, locale);

const four = visit([["voi", "09:12"], ["huou", "09:47"], ["hama", "10:38"], ["capybara", "11:05"]]);

describe("wrap plan", () => {
  it("has five slides from the first photo and grows to eight", () => {
    expect([1, 2, 3, 4, 5, 7, 12, 18].map((n) => planWrap(ids.slice(0, n)).slides)).toEqual([5, 5, 5, 5, 5, 6, 7, 8]);
  });

  it("shows every stop large once, the cover photo first", () => {
    for (let n = 1; n <= ids.length; n++) {
      const order = ids.slice(0, n);
      const plan = planWrap(order, order[n - 1]);
      expect(plan.cover[0]).toBe(order[n - 1]);
      expect([...plan.cover, ...plan.mids.flat()].sort()).toEqual([...order].sort());
      expect(Math.max(...plan.mids.map((mid) => mid.length))).toBeLessThanOrEqual(4);
      expect(new Set(stackOf(order)).size).toBe(Math.min(5, n));
    }
  });
});

describe("wrap loop", () => {
  const pic = (w: number) => ({ el: {} as CanvasImageSource, w, h: 1 });
  const live: LivePhoto = { photos: [pic(99)], burst: [1, 2, 3, 4].map(pic) };

  it("is complete on the first frame and again at the end", () => {
    for (const t of [0, LOOP_S - 0.01]) {
      expect(written(t, [3, 4])).toEqual([0, 1]);
      expect(landed(t, [1, 1.2]).alpha).toBe(1);
      expect(undeveloped(t, [1, 2])).toBe(0);
    }
    expect(landed(0.8, [1, 1.2]).alpha).toBe(0);
    expect(undeveloped(0.8, [1, 2])).toBe(1);
    expect(liveFrame(live, 0)?.w).toBe(99);
    expect(liveFrame(live, 2.1)?.w).toBe(1);
  });

  it("flips through a photobooth strip and holds a photo with no burst", () => {
    const strip: LivePhoto = { photos: [1, 2, 3, 4].map(pic), burst: [] };
    expect([0, 0.5, 1, 1.5, 2].map((t) => liveFrame(strip, t)?.w)).toEqual([1, 2, 3, 4, 1]);
    expect(liveFrame({ photos: [pic(7)], burst: [] }, 2)?.w).toBe(7);
  });
});

describe("wrap lines", () => {
  it("has unique ids, real stations and both languages", () => {
    const all = [...WRAP_LINES, ...WRAP_RESULTS];
    expect(new Set(all.map((line) => line.id)).size).toBe(all.length);
    for (const line of all) {
      expect(Object.values(line.vi).join("")).not.toBe("");
      expect(Object.values(line.en).join("")).not.toBe("");
      for (const id of [...(line.needs?.stop ?? []), ...("animal" in line ? [line.animal] : [])]) expect(getSpot(id)?.id).toBe(id);
    }
  });

  it("fills every place for any visit, with no blanks and no line used twice", () => {
    for (const locale of ["vi", "en"] as const) {
      for (let n = 1; n <= ids.length; n++) {
        const state = visit(ids.slice(0, n).map((id, i) => [id, `${String(9 + Math.floor(i / 6)).padStart(2, "0")}:${String((i % 6) * 10).padStart(2, "0")}`]));
        const chosen = Object.values(words(state, notes({ seed: n }), locale));
        for (const word of chosen) {
          expect(word.id).not.toBeNull();
          expect(word.text.join("")).not.toMatch(/[{}]|undefined|null/);
        }
        expect(new Set(chosen.map((word) => word.id)).size).toBe(chosen.length);
      }
    }
  });

  it("gives two phones on the same walk different lines, and one phone the same lines", () => {
    const of = (seed: number) => JSON.stringify(words(four, notes({ seed })));
    expect(of(1)).toBe(of(1));
    expect(of(1)).not.toBe(of(2));
  });

  it("keeps a photo's line while the walk goes on", () => {
    const first = visit([["voi", "09:12"]]);
    const own = notes();
    const line = chooseWords([captionSpot("voi", 0)], wrapFacts(first, own, NO_GPS), own, "vi")["c:voi"]!;
    expect(words(four, notes({ picks: { "c:voi": line.id! } }))["c:voi"]).toEqual(line);
  });

  it("only says what the phone knows", () => {
    const facts = wrapFacts(four, notes(), NO_GPS);
    const open = wrapSpots(four.order, 1).flatMap((spot) => linesFor(spot, facts, notes()));
    expect(open.some((line) => line.needs?.minKm || line.needs?.noSelfie || line.needs?.minRetakes)).toBe(false);
    const walked = wrapFacts(four, notes({ retakes: { voi: 4 } }), { km: 3.4, startedAt: null });
    const more = linesFor({ key: "bia", slot: "bia" }, walked, notes({ retakes: { voi: 4 } }));
    expect(more.some((line) => line.needs?.minKm)).toBe(true);
    expect(more.some((line) => line.needs?.minTopRetakes)).toBe(true);
  });

  it("leaves weekday jokes out on a holiday", () => {
    const weekday = (day: string) => {
      const state = visit([["voi", "09:12"]], day);
      return linesFor({ key: "bia", slot: "bia" }, wrapFacts(state, notes(), NO_GPS), notes()).some((line) => line.needs?.weekday);
    };
    expect(weekday("2027-01-04")).toBe(true);
    expect(weekday("2027-01-01")).toBe(false);
  });

  it("swaps a line for another true one and drops the visitor's own words", () => {
    const own = notes({ own: { "c:voi": ["của mình"] } });
    expect(words(four, own)["c:voi"]!.text).toEqual(["của mình"]);
    const next = nextLine(captionSpot("voi", 0), words(four, own), wrapFacts(four, own, NO_GPS), own)!;
    expect(next.own["c:voi"]).toBeUndefined();
    expect(words(four, next)["c:voi"]!.id).toBe(next.picks["c:voi"]);
  });

  it("has at least five different lines of its own for every stop, in both languages", () => {
    for (const id of ids) {
      const state = visit([[id, "09:12"]]);
      const own = linesFor(captionSpot(id, 0), wrapFacts(state, notes(), NO_GPS), notes()).filter(isStopLine);
      expect(new Set(own.map((line) => line.vi)).size, id).toBeGreaterThanOrEqual(5);
      expect(new Set(own.map((line) => line.en)).size, id).toBeGreaterThanOrEqual(5);
    }
  });

  it("random lines mix the stop's own with shared ones and repeat none until all were seen", () => {
    const state = visit([["casau", "09:12"]]);
    const spot = captionSpot("casau", 0);
    let own = notes();
    const facts = wrapFacts(state, own, NO_GPS);
    const pool = linesFor(spot, facts, own);
    const seen: string[] = [];
    for (let i = 0; i < pool.length; i++) {
      seen.push(words(state, own)["c:casau"]!.id!);
      own = nextLine(spot, words(state, own), facts, own)!;
    }
    expect(new Set(seen).size).toBe(pool.length);
    expect(seen.slice(0, 3).map((id) => id.startsWith("casau-"))).toEqual([true, true, false]);
  });

  it("another photo at the same stop gets another line", () => {
    const state = visit([["voi", "09:12"]]);
    const first = (retakes: number, seed: number) => words(state, notes({ seed, ...(retakes ? { retakes: { voi: retakes } } : {}) }))["c:voi"]!.id;
    expect([1, 2, 3, 4, 5, 6, 7, 8].filter((seed) => first(0, seed) !== first(1, seed)).length).toBeGreaterThanOrEqual(6);
  });

  it("fits typed words on two rows and gives the picked line back when they are erased", () => {
    expect(fitOwn("  một\n\nhai  ba \nbốn")).toBe("một\nhai ba bốn");
    expect(fitOwn("a".repeat(40)).split(" ").every((word) => word.length <= 18)).toBe(true);
    const picked = notes({ picks: { "c:voi": "voi-chuthich-3" } });
    const typed = withOwn(picked, "c:voi", "của mình");
    expect(words(four, typed)["c:voi"]!.text).toEqual(["của mình"]);
    expect(words(four, withOwn(typed, "c:voi", " "))["c:voi"]!.id).toBe("voi-chuthich-3");
  });

  it("reads back what it stored and refuses anything else", () => {
    const own = notes({ retakes: { voi: 2 }, taken: { voi: { selfie: true, secs: 9 } }, cover: "voi", saved: 3 });
    expect(parseNotes(JSON.stringify(own))).toEqual(own);
    expect(parseNotes("{}")).toBeNull();
    expect(parseNotes("not json")).toBeNull();
  });
});

describe("milestones", () => {
  const morning = (n: number) => visit(ANIMALS.slice(0, n).map((a, i) => [a.id, `${String(9 + Math.floor(i / 6)).padStart(2, "0")}:${String((i % 6) * 10).padStart(2, "0")}`]));

  it("opens the album at 3, the finals at 8 and the wrap at 12", () => {
    expect([1, 3, 4, 8, 11, 12].map(justOpened)).toEqual([null, "album", null, "finals", null, "wrapped"]);
    for (const n of [0, 2, 5, 11, 12]) expect(goalText(n, "vi")).not.toMatch(/[{}]/);
    expect(goalText(5, "vi")).toContain("3");
  });

  it("builds a short album that never names the visitor's animal", () => {
    for (const n of [3, 8, 11]) {
      const state = morning(n);
      const plan = planWrap(state.order, undefined, true);
      expect(plan.slides).toBe(plan.mids.length + 2);
      expect(wrapSpots(state.order, plan.mids.length, true).some((spot) => spot.slot === "ketqua")).toBe(false);
    }
  });

  it("picks two different finalists, and the result is one of them whatever happens later", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const at8 = morning(8);
      const own = notes({ seed });
      const pair = pickFinalists(wrapFacts(at8, own, NO_GPS), own);
      expect(new Set(pair).size).toBe(2);
      for (const id of pair) expect(WRAP_FINALISTS[id]!.vi).toBeTruthy();
      const later = notes({ seed, finalists: pair, retakes: { voi: 5 } });
      const result = Object.values(words(morning(12), later, "vi", { km: 5, startedAt: null })).find((word) => word.animal);
      expect(pair).toContain(result!.animal);
    }
  });

  it("gives a new clue after every stop, about the finalists only once they are known", () => {
    const own = notes({ finalists: ["soc", "capybara"] });
    const state = morning(12);
    for (let i = 8; i < 11; i++)
      for (const line of linesFor(clueSpot(state.order[i]!, i), wrapFacts(state, own, NO_GPS), own)) {
        const animal = WRAP_CLUES.find((clue) => clue.id === line.id)!.animal;
        if (animal) expect(["soc", "capybara"]).toContain(animal);
      }
  });
});

describe("film looks", () => {
  const through = (rgb: number[], id: string) => {
    const px = new Uint8ClampedArray([...rgb, 255]);
    developPixels(px, filmOf(id)!);
    return [...px.slice(0, 3)] as [number, number, number];
  };
  const hue = ([r, g, b]: number[]) => (g! - b!) / (r! - b!);

  it("never darkens a brighter tone", () => {
    for (const film of [...FILMS, RARE_FILM]) {
      const curve = toneCurve(film.tone);
      for (let v = 1; v < 256; v++) expect(curve[v]!).toBeGreaterThanOrEqual(curve[v - 1]!);
    }
  });

  it("keeps skin skin-coloured, light to dark", () => {
    for (const skin of [[236, 194, 168], [214, 160, 124], [178, 122, 88], [132, 86, 60]]) {
      expect(skinness(...(skin as [number, number, number]))).toBeGreaterThan(0.6);
      for (const film of [...FILMS, RARE_FILM].filter((one) => !one.mono)) {
        const out = through(skin, film.id);
        expect(out[0]).toBeGreaterThan(out[1]);
        expect(out[1]).toBeGreaterThan(out[2]);
        expect(Math.abs(hue(out) - hue(skin))).toBeLessThan(0.2);
      }
    }
    expect(skinness(60, 140, 50)).toBe(0);
    expect(skinness(90, 120, 200)).toBe(0);
  });

  it("gives leaves a different colour in each film, and none in black and white", () => {
    const leaves = FILMS.map((film) => through([70, 130, 50], film.id));
    expect(new Set(leaves.map(String)).size).toBe(FILMS.length);
    const [r, g, b] = through([70, 130, 50], "den");
    expect([r, g]).toEqual([b, r]);
  });
});

describe("photo templates", () => {
  it("opens one template per station, and the hidden one only at hidden spots", () => {
    expect(new Set(ANIMALS.map((a) => templateFor(a.id)))).toEqual(new Set(TEMPLATE_IDS.filter((id) => id !== "hidden")));
    for (const egg of EGGS) expect(templateFor(egg.id)).toBe("hidden");
    for (const id of ids) expect(TEMPLATE_IDS).toContain(templateFor(id));
  });
});
