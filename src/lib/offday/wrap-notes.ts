/** What this phone remembers about its wrap: which lines, own words, retakes and the cover. Never sent anywhere. */
export type WrapNotes = {
  /** Two people on the same walk still get different lines. */
  seed: number;
  /** Line chosen for a slot, by "change line". */
  picks: Record<string, string>;
  /** The visitor's own words: one text, or [left, right] on the last slide. */
  own: Record<string, string[]>;
  retakes: Record<string, number>;
  /** How the photo at a stop was taken. */
  taken: Record<string, Taken>;
  cover: string | null;
  /** The two animals left at the eighth stop. Empty before that. */
  finalists: string[];
  /** How many stops were in the wrap when it was last saved to the phone. */
  saved: number;
};

export type Taken = {
  /** Front camera. False for the back camera and for a library photo. */
  selfie: boolean;
  /** Seconds the camera was open there, retakes included. */
  secs: number;
};

export const WRAP_NOTES_KEY = "taptap_offday_wrap_v1";

export function newNotes(): WrapNotes {
  return { seed: Math.floor(Math.random() * 1e9), picks: {}, own: {}, retakes: {}, taken: {}, cover: null, finalists: [], saved: 0 };
}

export function saveNotes(notes: WrapNotes): void {
  try {
    window.localStorage.setItem(WRAP_NOTES_KEY, JSON.stringify(notes));
  } catch {
    /* storage blocked: the choices last until the page closes */
  }
}

const record = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

export function parseNotes(raw: string | null): WrapNotes | null {
  try {
    const v = record(JSON.parse(raw ?? "null"));
    if (!Number.isFinite(v.seed)) return null;
    const keep = <V>(from: unknown, ok: (x: unknown) => x is V) =>
      Object.fromEntries(Object.entries(record(from)).filter((e): e is [string, V] => ok(e[1])));
    return {
      seed: Number(v.seed),
      picks: keep(v.picks, (x): x is string => typeof x === "string"),
      own: keep(v.own, (x): x is string[] => Array.isArray(x) && x.every((s) => typeof s === "string")),
      retakes: keep(v.retakes, (x): x is number => typeof x === "number" && x > 0),
      taken: keep(v.taken, (x): x is Taken => typeof record(x).selfie === "boolean" && Number.isFinite(record(x).secs)),
      cover: typeof v.cover === "string" ? v.cover : null,
      finalists: Array.isArray(v.finalists) && v.finalists.length === 2 && v.finalists.every((id) => typeof id === "string") ? v.finalists : [],
      saved: Number.isFinite(v.saved) ? Number(v.saved) : 0,
    };
  } catch {
    return null;
  }
}

/** Reads the notes, making them on first use so the seed stays the same all day. */
export function loadNotes(): WrapNotes {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(WRAP_NOTES_KEY);
  } catch {
    /* storage blocked */
  }
  const kept = parseNotes(raw);
  if (kept) return kept;
  const made = newNotes();
  saveNotes(made);
  return made;
}

/** The white foot of a print holds two rows of handwriting. */
export const OWN_MAX = 40;

/** Makes typed words fit the foot of a print: two rows at most, and no endless word. Empty when nothing was written. */
export function fitOwn(typed: string): string {
  const [top = "", ...rest] = typed.split("\n").map((row) => row.trim().replace(/\s+/g, " ")).filter(Boolean);
  return [top, rest.join(" ")].filter(Boolean).join("\n").replace(/[^\s]{18}(?=[^\s])/gu, "$& ");
}

/** The visitor's own words for a spot. Without any, the line from before comes back. */
export function withOwn(notes: WrapNotes, key: string, typed: string): WrapNotes {
  const own = { ...notes.own };
  delete own[key];
  const text = fitOwn(typed);
  return { ...notes, own: text ? { ...own, [key]: [text] } : own };
}

/** A line from the bank for a spot, in place of whatever was there. */
export function withLine(notes: WrapNotes, key: string, id: string): WrapNotes {
  const next = withOwn(notes, key, "");
  return { ...next, picks: { ...next.picks, [key]: id } };
}

/** The next photo there may get another line ("take 3, stubborn"), unless the visitor wrote their own. */
export function addRetake(stopId: string): void {
  const notes = loadNotes();
  const picks = { ...notes.picks };
  delete picks[`c:${stopId}`];
  delete picks[`m:${stopId}`];
  saveNotes({ ...notes, picks, retakes: { ...notes.retakes, [stopId]: (notes.retakes[stopId] ?? 0) + 1 } });
}

export function addTaken(stopId: string, selfie: boolean, secs: number): void {
  const notes = loadNotes();
  const before = notes.taken[stopId]?.secs ?? 0;
  saveNotes({ ...notes, taken: { ...notes.taken, [stopId]: { selfie, secs: Math.round(before + secs) } } });
}

export function clearNotes(): void {
  try {
    window.localStorage.removeItem(WRAP_NOTES_KEY);
  } catch {
    /* ignore */
  }
}
