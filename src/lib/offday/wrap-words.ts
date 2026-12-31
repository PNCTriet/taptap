/** Picks the lines of a wrap from what the phone already knows. Nobody is asked anything. */
import { ANIMALS, getEgg, getSpot } from "@/data/offday/animals";
import { MILESTONES } from "@/data/offday/milestones";
import {
  WRAP_CLUES,
  WRAP_LINES,
  WRAP_REMARKS,
  WRAP_RESULTS,
  WRAP_STATS,
  type WrapClue,
  type WrapLine,
  type WrapRemark,
  type WrapResult,
  type WrapStat,
} from "@/data/offday/wrap-lines";
import { clock } from "@/lib/offday/canvas-kit";
import type { OffdayState } from "@/lib/offday/state";
import type { WrapNotes } from "@/lib/offday/wrap-notes";

type AnyLine = WrapLine | WrapStat | WrapRemark | WrapClue | WrapResult;
export type WrapSlot = AnyLine["slot"];
const BANK: AnyLine[] = [...WRAP_LINES, ...WRAP_STATS, ...WRAP_REMARKS, ...WRAP_CLUES, ...WRAP_RESULTS];

export type WrapFacts = {
  arrive: Date;
  end: Date;
  /** Only when GPS recorded the walk. */
  km: number | null;
  /** From the first photo to the last. */
  minutes: number;
  photos: number;
  stops: number;
  /** Middle gap between two photos, in minutes. Null under 3 stops. */
  gap: number | null;
  retakes: number;
  first: string | null;
  last: string | null;
  missing: number;
  hidden: number;
  selfies: number;
  /** Some photo has no record of how it was taken, so "never" cannot be claimed. */
  unknownCamera: boolean;
  /** Most retaken stop. */
  top: { id: string; retakes: number } | null;
  /** Where the camera stayed open longest. */
  long: { id: string; minutes: number } | null;
  /** Longest stretch between two photos. */
  pause: { from: string; to: string; minutes: number } | null;
};

const FAST_GAP = 6;
const SLOW_GAP = 20;
/** The app was opened this long before the first photo at most, else the photo's own clock counts as arrival. */
const ARRIVE_LEAD_MS = 45 * 60_000;

export function wrapFacts(state: OffdayState, notes: WrapNotes, walk: { km: number | null; startedAt: number | null }): WrapFacts {
  const at = (id: string) => new Date(state.drawings[id]!.createdAt).getTime();
  const ids = state.order.filter((id) => state.drawings[id]).sort((a, b) => at(a) - at(b));
  const times = ids.map(at);
  const first = times[0] ?? Date.now();
  const last = times[times.length - 1] ?? first;
  const lead = walk.startedAt === null ? -1 : first - walk.startedAt;
  const pauses = ids.slice(1).map((id, i) => ({ from: ids[i]!, to: id, minutes: Math.round((times[i + 1]! - times[i]!) / 60_000) }));
  const gaps = pauses.map((pause) => pause.minutes).sort((a, b) => a - b);
  const most = <V>(list: V[], size: (v: V) => number) => list.reduce<V | null>((best, v) => (size(v) > (best ? size(best) : 0) ? v : best), null);
  return {
    arrive: new Date(lead >= 0 && lead <= ARRIVE_LEAD_MS ? walk.startedAt! : first),
    end: new Date(last),
    km: walk.km,
    minutes: Math.round((last - first) / 60_000),
    photos: ids.reduce((sum, id) => sum + (state.drawings[id]!.filterId === "booth" ? 4 : 1), 0),
    stops: ids.length,
    gap: ids.length >= 3 ? gaps[Math.floor(gaps.length / 2)]! : null,
    retakes: ids.reduce((sum, id) => sum + (notes.retakes[id] ?? 0), 0),
    first: ids[0] ?? null,
    last: ids[ids.length - 1] ?? null,
    missing: ANIMALS.filter((animal) => !state.drawings[animal.id]).length,
    hidden: ids.filter((id) => getEgg(id)).length,
    selfies: ids.filter((id) => notes.taken[id]?.selfie).length,
    unknownCamera: ids.some((id) => !notes.taken[id]),
    top: most(ids.map((id) => ({ id, retakes: notes.retakes[id] ?? 0 })), (v) => v.retakes),
    long: most(ids.map((id) => ({ id, minutes: Math.round((notes.taken[id]?.secs ?? 0) / 60) })), (v) => v.minutes),
    pause: most(pauses, (v) => v.minutes),
  };
}

/** Where a line is written. `stop` and `index` are set for captions. */
export type WrapSpot = { key: string; slot: WrapSlot; stop?: string; index?: number };

export const captionSpot = (stop: string, index: number): WrapSpot => ({ key: `c:${stop}`, slot: "chuthich", stop, index });

/** The hint shown right after a photo lands in the wrap. Never printed on the wrap itself. */
export const clueSpot = (stop: string, index: number): WrapSpot => ({ key: `m:${stop}`, slot: "manhmoi", stop, index });

/** How many numbers the numbers slide shows. */
export const STATS = 3;

/**
 * Captions in visit order first, so a photo keeps its line while the walk goes on. Then the result, the title and
 * the numbers, which have the fewest true lines; the notes beside the photos have the most and take what is left.
 */
export function wrapSpots(order: string[], mids: number, album = false): WrapSpot[] {
  const notes = Array.from({ length: mids }, (_, i): WrapSpot => ({ key: `giua:${i}`, slot: "giua" }));
  // The album has its own title, so the wrap at the end does not open with a line already seen.
  if (album) return [...order.map(captionSpot), { key: "album", slot: "bia" }, ...notes];
  return [
    ...order.map(captionSpot),
    { key: "album", slot: "bia" },
    { key: "ketqua", slot: "ketqua" },
    { key: "bia", slot: "bia" },
    ...Array.from({ length: STATS }, (_, i): WrapSpot => ({ key: `so:${i}`, slot: "so" })),
    { key: "nhanxet", slot: "nhanxet" },
    ...notes,
  ];
}

/** Animal names sit inside a sentence, so they are lower case unless they are a proper name. */
export function nameIn(id: string | null | undefined, locale: "en" | "vi"): string | null {
  const name = getSpot(id)?.short[locale];
  return !name ? null : id === "mimi" ? name : name.toLocaleLowerCase(locale);
}

const parts = (text: AnyLine["vi"]): readonly string[] => {
  if (typeof text === "string") return [text];
  if ("ten" in text) return [text.ten, text.lydo];
  if ("so" in text) return [text.so, text.chu];
  return "to" in text ? [text.to, text.nho] : text;
};
const holes = (line: AnyLine) => [...parts(line.vi), ...parts(line.en)].flatMap((text) => [...text.matchAll(/\{([^}]+)\}/g)].map((hole) => hole[1]!));

const camMinutes = (spot: WrapSpot, facts: WrapFacts, notes: WrapNotes) =>
  spot.stop ? Math.round((notes.taken[spot.stop]?.secs ?? 0) / 60) : facts.long?.minutes ?? 0;

function values(facts: WrapFacts, spot: WrapSpot, notes: WrapNotes, locale: "en" | "vi"): Record<string, string | null> {
  const presses = spot.stop ? 1 + (notes.retakes[spot.stop] ?? 0) : facts.stops + facts.retakes;
  return {
    gio: clock(facts.arrive).replace(/^0/, ""),
    km: facts.km !== null && facts.km >= 0.1 ? facts.km.toFixed(1).replace(".", locale === "vi" ? "," : ".") : null,
    "km-0,1": facts.km !== null && facts.km >= 0.2 ? (facts.km - 0.1).toFixed(1).replace(".", locale === "vi" ? "," : ".") : null,
    phut: facts.minutes > 0 ? String(facts.minutes) : null,
    anh: String(facts.photos),
    "anh-1": facts.photos > 1 ? String(facts.photos - 1) : null,
    diem: String(facts.stops),
    lan: String(presses),
    gioxong: clock(facts.end).replace(/^0/, ""),
    thieu: facts.missing > 0 ? String(facts.missing) : null,
    dau: nameIn(facts.first, locale),
    cuoi: facts.stops > 1 ? nameIn(facts.last, locale) : null,
    connhieu: nameIn(facts.top?.id, locale),
    lannhieu: facts.top ? String(facts.top.retakes + 1) : null,
    conlau: nameIn(facts.long?.id, locale),
    phutlau: String(camMinutes(spot, facts, notes) || "") || null,
    nghi: facts.pause ? String(facts.pause.minutes) : null,
    tu: nameIn(facts.pause?.from, locale),
    den: nameIn(facts.pause?.to, locale),
    selfie: facts.selfies ? String(facts.selfies) : null,
    an: facts.hidden ? String(facts.hidden) : null,
  };
}

/** Days off work in Vietnam, when a joke about the day of the week would be wrong. Tết 2027 is 6 February. */
function isHoliday(day: Date): boolean {
  const at = `${day.getMonth() + 1}/${day.getDate()}`;
  return ["1/1", "4/30", "5/1", "9/2"].includes(at) || (day.getFullYear() === 2027 && day.getMonth() === 1 && day.getDate() >= 4 && day.getDate() <= 10);
}

const chapter = (nth: number): 1 | 2 | 3 => (nth <= MILESTONES[0]!.at ? 1 : nth <= MILESTONES[1]!.at ? 2 : 3);

export function fits(line: AnyLine, spot: WrapSpot, facts: WrapFacts, notes: WrapNotes): boolean {
  if (line.slot !== spot.slot) return false;
  const known = values(facts, spot, notes, "vi");
  if (holes(line).some((name) => !known[name])) return false;
  // Clues come in three chapters: before the album, on the way to the final, and after it.
  if (line.slot === "manhmoi" && !line.chang.includes(chapter((spot.index ?? 0) + 1))) return false;
  const n = line.needs;
  if (!n) return true;
  const arrive = clock(facts.arrive);
  const retakes = spot.stop ? notes.retakes[spot.stop] ?? 0 : facts.retakes;
  return !(
    (n.stop && !(spot.stop && n.stop.includes(spot.stop))) ||
    (n.photo === "first" && spot.index !== 0) ||
    (n.arriveAfter && arrive < n.arriveAfter) ||
    (n.arriveBefore && arrive >= n.arriveBefore) ||
    (n.weekday && (isHoliday(facts.arrive) || !n.weekday.includes(facts.arrive.getDay()))) ||
    (n.minKm !== undefined && (facts.km === null || facts.km < n.minKm)) ||
    (n.minMinutes !== undefined && facts.minutes < n.minMinutes) ||
    (n.minPhotos !== undefined && facts.photos < n.minPhotos) ||
    (n.maxPhotos !== undefined && facts.photos > n.maxPhotos) ||
    (n.minStops !== undefined && facts.stops < n.minStops) ||
    (n.fast && (facts.gap === null || facts.gap > FAST_GAP)) ||
    (n.slow && (facts.gap === null || facts.gap < SLOW_GAP)) ||
    (n.minRetakes !== undefined && retakes < n.minRetakes) ||
    (n.maxRetakes !== undefined && retakes > n.maxRetakes) ||
    (n.minTopRetakes !== undefined && (facts.top?.retakes ?? 0) < n.minTopRetakes) ||
    (n.minCamMinutes !== undefined && camMinutes(spot, facts, notes) < n.minCamMinutes) ||
    (n.minGap !== undefined && (facts.pause?.minutes ?? 0) < n.minGap) ||
    (n.minSelfies !== undefined && facts.selfies < n.minSelfies) ||
    (n.noSelfie && (facts.selfies > 0 || facts.photos < 3 || facts.unknownCamera)) ||
    (n.selfie !== undefined && notes.taken[spot.stop ?? ""]?.selfie !== n.selfie) ||
    (n.minHidden !== undefined && facts.hidden < n.minHidden) ||
    (n.minMissing !== undefined && facts.missing < n.minMissing) ||
    (n.maxMissing !== undefined && facts.missing > n.maxMissing)
  );
}

/** A fixed shuffle: the same phone always gets the same order. */
function shuffle(seed: number, id: string): number {
  let h = seed ^ 0x9e3779b9;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/** The two finalists first, then the bank's own order, rare to common. */
function rankResults(results: WrapResult[], notes: WrapNotes): WrapResult[] {
  return results.sort((a, b) => Number(!notes.finalists.includes(a.animal)) - Number(!notes.finalists.includes(b.animal)));
}

const CALM = "capybara";
/** Results that may stop being true before the last stop. */
const shaky = ({ needs }: WrapResult) => Boolean(needs?.fast || needs?.slow || needs?.noSelfie || needs?.maxRetakes !== undefined);

/** Two animals the visitor may still turn out to be. One of them is always the result at the end. */
export function pickFinalists(facts: WrapFacts, notes: WrapNotes): string[] {
  if (notes.finalists.length === 2) return notes.finalists;
  const [first, second] = linesFor({ key: "ketqua", slot: "ketqua" }, facts, notes) as WrapResult[];
  if (first && second) return [first.animal, shaky(first) && shaky(second) ? CALM : second.animal];
  // Nothing but the calm one is true yet: it meets the last animal a clue pointed at, or any other.
  const hinted = Object.entries(notes.picks).flatMap(([key, id]) => (key.startsWith("m:") ? WRAP_CLUES.find((clue) => clue.id === id)?.animal ?? [] : []));
  const other = WRAP_RESULTS.filter((result) => result.animal !== CALM).sort((a, b) => shuffle(notes.seed, a.id) - shuffle(notes.seed, b.id))[0]!;
  return [hinted.reverse().find((animal) => animal !== CALM) ?? other.animal, CALM];
}

export const resultOf = (animal: string): WrapResult => WRAP_RESULTS.find((result) => result.animal === animal)!;

/** Every line that is true for this spot, best first. */
export function linesFor(spot: WrapSpot, facts: WrapFacts, notes: WrapNotes, bank: AnyLine[] = BANK): AnyLine[] {
  const all = bank.filter((line) => fits(line, spot, facts, notes));
  if (spot.slot === "ketqua") return rankResults(all as WrapResult[], notes);
  const open = all.sort((a, b) => shuffle(notes.seed, a.id) - shuffle(notes.seed, b.id));
  const told = open.filter((line) => line.needs);
  const plain = open.filter((line) => !line.needs);
  // What the visitor actually did comes first. Captions take turns, so the animals do not get every line.
  const plainFirst = spot.slot === "chuthich" && (spot.index ?? 0) % 2 === 1 && !told.some((line) => line.needs?.minRetakes);
  // A clue should lead somewhere: ones about a possible result first, and only the finalists once they are known.
  if (spot.slot === "manhmoi") {
    const to = (line: AnyLine) => ("animal" in line ? line.animal : undefined);
    return [...told, ...plain]
      .filter((line) => !to(line) || !notes.finalists.length || notes.finalists.includes(to(line)!))
      .sort((a, b) => Number(!to(a)) - Number(!to(b)));
  }
  const rank = (line: AnyLine) => (line.needs?.minRetakes ? 0 : 1);
  told.sort((a, b) => rank(a) - rank(b));
  return plainFirst ? [...plain, ...told] : [...told, ...plain];
}

const say = (line: AnyLine, known: Record<string, string | null>, locale: "en" | "vi") =>
  parts(line[locale]).map((text) => text.replace(/\{([^}]+)\}/g, (_, name: string) => known[name] ?? ""));

export type WrapWords = Record<string, { id: string | null; text: string[]; animal?: string }>;

export function chooseWords(spots: WrapSpot[], facts: WrapFacts, notes: WrapNotes, locale: "en" | "vi", bank: AnyLine[] = BANK): WrapWords {
  const pools = spots.map((spot) => linesFor(spot, facts, notes, bank));
  const picked = spots.map((spot, i) => (notes.own[spot.key] ? undefined : pools[i]!.find((line) => line.id === notes.picks[spot.key])));
  const used = new Set(picked.flatMap((line) => (line ? [line.id] : [])));
  // "km-bia-1" and "km-giua-1" tell the same joke about the same number, so one wrap uses only one of them.
  const about = (line: AnyLine) => [line.id.split("-")[0]!, ...(line.slot === "chuthich" ? [] : holes(line))];
  const told = new Set<string>();
  const slotTold = new Set<string>();
  const words: WrapWords = {};
  spots.forEach((spot, i) => {
    const own = notes.own[spot.key];
    if (own) {
      const result = pools[i]!.find((line): line is WrapResult => line.slot === "ketqua");
      words[spot.key] = { id: null, text: own, ...(result ? { animal: result.animal } : {}) };
      return;
    }
    const free = pools[i]!.filter((one) => !used.has(one.id));
    const choosy = spot.slot !== "chuthich" && spot.slot !== "ketqua";
    const line =
      picked[i] ??
      (choosy ? free.find((one) => !about(one).some((it) => told.has(it))) ?? free.find((one) => !about(one).some((it) => slotTold.has(`${spot.slot} ${it}`))) : undefined) ??
      free[0];
    if (line) {
      used.add(line.id);
      for (const it of about(line)) {
        told.add(it);
        slotTold.add(`${spot.slot} ${it}`);
      }
    }
    words[spot.key] = {
      id: line?.id ?? null,
      ...(line && "animal" in line ? { animal: line.animal } : {}),
      text: line ? say(line, values(facts, spot, notes, locale), locale) : [],
    };
  });
  return words;
}

/** The next unused line for a spot, or null when there is no other. Drops the visitor's own words there. */
export function nextLine(spot: WrapSpot, words: WrapWords, facts: WrapFacts, notes: WrapNotes, bank: AnyLine[] = BANK): WrapNotes | null {
  const pool = linesFor(spot, facts, notes, bank);
  const now = words[spot.key]?.id;
  const taken = new Set(Object.entries(words).flatMap(([key, word]) => (key !== spot.key && word.id ? [word.id] : [])));
  const from = pool.findIndex((line) => line.id === now);
  for (let step = 1; step <= pool.length; step++) {
    const line = pool[(from + step + pool.length) % pool.length]!;
    if (line.id === now || taken.has(line.id)) continue;
    const own = { ...notes.own };
    delete own[spot.key];
    return { ...notes, own, picks: { ...notes.picks, [spot.key]: line.id } };
  }
  return null;
}

export type CaptionChoice = { id: string; text: string };

/** What a visitor can put under one photo: lines written for that stop only, and lines that fit any stop. */
export function captionChoices(spot: WrapSpot, words: WrapWords, facts: WrapFacts, notes: WrapNotes, locale: "en" | "vi"): { stop: CaptionChoice[]; any: CaptionChoice[] } {
  const elsewhere = new Set(Object.entries(words).flatMap(([key, word]) => (key !== spot.key && word.id ? [word.id] : [])));
  const known = values(facts, spot, notes, locale);
  const open = linesFor(spot, facts, notes).filter((line) => !elsewhere.has(line.id));
  const own = (line: AnyLine) => line.needs?.stop?.length === 1;
  const read = (lines: AnyLine[]) => lines.map((line) => ({ id: line.id, text: say(line, known, locale)[0]! }));
  return {
    stop: read(open.filter(own)),
    // What happened at this very photo first, then the rest.
    any: read(open.filter((line) => !own(line)).sort((a, b) => Number(!a.needs) - Number(!b.needs))),
  };
}
