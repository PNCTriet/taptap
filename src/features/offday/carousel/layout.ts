/**
 * Where everything sits on each slide, in 1080x1350 slide coordinates.
 * A print that lies across a join appears on both slides and never moves, so two neighbouring
 * clips always meet, even when Instagram starts them at different times.
 */
import { MILESTONES, animalsMet } from "@/data/offday/milestones";
import { WRAP_FINALISTS, WRAP_MILESTONES, WRAP_RESULT_INTRO } from "@/data/offday/wrap-lines";
import { SLIDE_H, SLIDE_W, stackOf } from "@/features/offday/carousel/plan";
import { extraLabel, type Extra, type WrapScene } from "@/features/offday/carousel/scene";
import { clock } from "@/lib/offday/canvas-kit";
import { resultOf } from "@/lib/offday/wrap-words";
import { PEN, cardBox, type CardKind, type Span, type Writing } from "@/lib/offday/instax";

type Locale = "en" | "vi";

export type Card = {
  kind: CardKind;
  cx: number;
  cy: number;
  w: number;
  deg: number;
  /** A stop plays its last second. An extra stands still. */
  stop?: string;
  extra?: Extra;
  /** The result animal, filled with the visitor's own photos. */
  mosaic?: string;
  /** Words key of an editable caption, else a fixed label. */
  key?: string;
  label?: string;
  /** Lies across a join: painted once, never moves. */
  still?: boolean;
  pop?: Span;
  develop?: Span;
  ink?: Span;
};

export type Note = {
  /** Words key and which part of it, when the visitor may change it. */
  key?: string;
  part?: number;
  text: string;
  x: number;
  y: number;
  deg: number;
  writing: Writing;
  ink?: Span;
  /** Never moves, not even the wobble. */
  still?: boolean;
  underline?: Span;
};

export type Slide = {
  cards: Card[];
  notes: Note[];
  hearts: { x: number; y: number; size: number; at: Span }[];
  drawing?: { id: string; x: number; y: number; w: number; pop: Span };
  logo?: { x: number; y: number; w: number };
};

const TITLE: Writing = { size: 116, max: 920, rows: 2, lead: 1.08 };
const NOTE: Writing = { size: 82, max: 390, rows: 4, lead: 1.16 };

const span = (from: number, long: number): Span => [from, from + long];

/** Prints across each join, by their place on the slide to the left. The last one is on its side, like the finish. */
const joinCard = (last: boolean): Card =>
  last ? { kind: "wide", cx: 1070, cy: 1120, w: 480, deg: -5, still: true } : { kind: "tall", cx: 1152, cy: 872, w: 306, deg: -2, still: true };

export function layoutWrap(scene: WrapScene, locale: Locale): Slide[] {
  const { plan, order, words, finalists } = scene;
  const vi = locale === "vi";
  const left = [...scene.extras];
  /** The next extra, from a stop that is not already on these slides when there is one. */
  const take = (avoid: string[] = []): Extra | undefined => {
    const i = left.findIndex((extra) => extra.look === "drawn" || !avoid.includes(extra.id));
    return left.splice(Math.max(0, i), 1)[0];
  };
  const ofStop = (id: string): Partial<Card> => ({ stop: id, key: `c:${id}` });
  const ofExtra = (extra: Extra | undefined): Partial<Card> => (extra ? { extra, label: extraLabel(extra, order, locale) } : {});

  // The photo slide of a one-photo visit gets its other moments before anything else does.
  const fillers = plan.mids.map((ids) => Array.from({ length: Math.max(0, 2 - ids.length) }, () => take()));
  const remarkPrint = plan.album ? undefined : take(stackOf(order).slice(0, 1));
  const joins = plan.mids.map((ids, i) => ({ ...joinCard(false), ...ofExtra(take([...ids, ...(i ? plan.mids[i - 1]! : plan.cover)])) }));
  const end = plan.mids[plan.mids.length - 1]!;
  if (!plan.album) joins.push({ ...joinCard(false), ...ofExtra(take(end)) }, { ...joinCard(false), ...ofExtra(take()) });
  joins.push({ ...joinCard(true), ...ofExtra(take(stackOf(order))), label: undefined });

  const title = plan.album ? "album" : "bia";
  const milestone = WRAP_MILESTONES[locale];
  const cover: Slide = {
    cards: coverCards(plan.cover.length).map((card, i) => ({
      ...card,
      ...ofStop(plan.cover[i]!),
      pop: span(0.9 + i * 0.3, 0.2),
      develop: span(1.1 + i * 0.3, 1.5),
      ink: span(2.2 + i * 0.4, 0.6),
    })),
    notes: [
      { key: title, text: words[title]?.text[0] ?? "", x: 56, y: 800, deg: -3, writing: TITLE, ink: [3.2, 4.3], underline: [4.3, 4.8] },
      { text: `${vi ? "Thảo Cầm Viên" : "Saigon Zoo"}, ${date(scene.day)}`, x: 345, y: 1212, deg: 0, writing: { size: 46, font: PEN, max: 560, rows: 1 }, still: true },
    ],
    hearts: [],
    logo: { x: 62, y: 1190, w: 250 },
  };

  const mids = plan.mids.map((ids, i): Slide => {
    const flip = i % 2 === 1;
    const shape = midCards(ids.length + fillers[i]!.length, flip);
    const cards = shape.cards.map((card, n): Card => ({
      ...card,
      ...(n < ids.length ? ofStop(ids[n]!) : ofExtra(fillers[i]![n - ids.length])),
      pop: n ? span(0.9 + n * 0.35, 0.2) : undefined,
      develop: n ? span(1.1 + n * 0.35, 1.6) : [0.8, 2.4],
      ink: span(2.2 + n * 0.5, 0.6),
    }));
    const at = ids.length > 1 ? scene.stops[ids[1]!]!.at : null;
    return {
      cards,
      notes: [
        { key: `giua:${i}`, text: words[`giua:${i}`]?.text[0] ?? "", ...shape.note, deg: -3, writing: NOTE, ink: [1, 2.4] },
        ...(shape.mark && at ? [{ text: clock(at).replace(/^0/, ""), x: shape.mark.x, y: shape.mark.y, deg: -6, writing: { size: 64, font: PEN, max: 260, rows: 1 }, ink: [3.2, 3.6] as Span }] : []),
      ],
      hearts: shape.mark ? [{ x: shape.mark.x + 84, y: shape.mark.y + 144, size: 72, at: [3.7, 3.9] }] : [],
    };
  });

  /** Three numbers down the slide, clear of the prints that lie across its joins. */
  const met = order.find((id) => scene.animals[id]);
  const numbers: Slide = {
    cards: [],
    notes: STAT_SPOTS.flatMap(({ x, y, deg }, i): Note[] => {
      const [big = "", small = ""] = words[`so:${i}`]?.text ?? [];
      const from = 0.9 + i * 1.3;
      return [
        { key: `so:${i}`, part: 0, text: big, x, y, deg, writing: { size: 190, max: 640, rows: 1 }, ink: [from, from + 0.5] },
        { key: `so:${i}`, part: 1, text: small, x: x + 10, y: y + 206, deg, writing: { size: 58, max: 640, rows: 2, lead: 1.12 }, ink: [from + 0.5, from + 1.1] },
      ];
    }),
    hearts: [],
    drawing: met ? { id: met, x: 720, y: 84, w: 290, pop: [0.8, 1] } : undefined,
  };

  const [remark = "", why = ""] = words.nhanxet?.text ?? [];
  const lines = remark.split("\n").length;
  const comment: Slide = {
    cards: remarkPrint ? [{ kind: "square", cx: 586, cy: 1000, w: 400, deg: 4, ...ofExtra(remarkPrint), pop: [2.6, 2.8], develop: [2.8, 4.2], ink: [3.8, 4.3] }] : [],
    notes: [
      { key: "nhanxet", part: 0, text: remark, x: 64, y: 90, deg: -3, writing: { size: 124, max: 940, rows: 4, lead: 1.06 }, ink: [0.8, 2.2] },
      { key: "nhanxet", part: 1, text: why, x: 70, y: 90 + lines * 132 + 26, deg: -3, writing: { size: 58, max: 900, rows: 2, lead: 1.12 }, ink: [2.2, 2.9] },
    ],
    hearts: [{ x: 880, y: 800, size: 84, at: [4.3, 4.5] }],
  };

  const [name = "", reason = ""] = words.ketqua?.text ?? [];
  const animal = words.ketqua?.animal;
  /** The visitor's own card: the animal made of every photo of the day. */
  const finish: Slide = {
    cards: animal && scene.shadows[animal] ? [{ kind: "square", cx: 620, cy: 742, w: 640, deg: 3, mosaic: animal, label: `${order.length} ${vi ? "tấm" : "photos"}, ${date(scene.day)}`, pop: [2.6, 2.8], develop: [2.8, 4], ink: [3.8, 4.3] }] : [],
    notes: [
      { text: WRAP_RESULT_INTRO[locale], x: 62, y: 60, deg: -3, writing: { size: 64, max: 620, rows: 1 }, ink: [0.8, 1.4] },
      { key: "ketqua", part: 0, text: name, x: 58, y: 146, deg: -3, writing: { size: 168, max: 940, rows: 1 }, ink: [1.4, 2.2], underline: [2.2, 2.6] },
      { key: "ketqua", part: 1, text: reason.replace(/\n/g, " "), x: 290, y: 1158, deg: -2, writing: { size: 50, max: 730, rows: 3, lead: 1.1 }, ink: [4, 5] },
    ],
    hearts: [],
    logo: { x: 806, y: 62, w: 214 },
  };

  const last = MILESTONES[MILESTONES.length - 1]!.at;
  const togo = last - animalsMet({ drawings: scene.stops });
  /** Third stop: the result is a secret. */
  const secret: Slide = {
    cards: [
      { kind: "square", cx: 620, cy: 700, w: 600, deg: 4, label: vi ? "đang điều tra" : "under investigation", pop: [1, 1.2], ink: [2.6, 3.2] },
    ],
    notes: [
      { text: WRAP_RESULT_INTRO[locale], x: 62, y: 90, deg: -3, writing: { size: 92, max: 900, rows: 1 }, ink: [0.8, 1.5] },
      { text: "???", x: 404, y: 500, deg: 0, writing: { size: 300, max: 480, rows: 1 }, ink: [1.5, 2.3] },
      {
        text: vi ? `còn ${togo} điểm nữa\nmới lật kết quả` : `${togo} more stops\nuntil the reveal`,
        x: 300, y: 1130, deg: -2, writing: { size: 66, max: 720, rows: 2, lead: 1.1 }, ink: [3.2, 4],
      },
    ],
    hearts: [],
    logo: { x: 806, y: 1246, w: 214 },
  };
  /** Eighth stop: two shapes, one of them is the visitor. */
  const duel: Slide = {
    cards: finalists.map((id, i) => ({
      kind: "tall" as const,
      cx: i ? 780 : 300,
      cy: i ? 596 : 546,
      w: 360,
      deg: i ? 4 : -4,
      extra: scene.shadows[id] ? { pic: scene.shadows[id], id, look: "drawn" as const } : undefined,
      label: resultOf(id)[locale].ten,
      pop: span(1 + i * 0.5, 0.2),
      ink: span(2 + i * 0.5, 0.5),
    })),
    notes: [
      { text: milestone.chungket[0]!.to, x: 62, y: 44, deg: -3, writing: { size: 88, max: 940, rows: 2, lead: 1.02 }, ink: [0.8, 1.6] },
      ...finalists.map((id, i): Note => ({
        text: WRAP_FINALISTS[id]?.[locale] ?? "", x: i ? 596 : 112, y: i ? 930 : 868, deg: i ? 2 : -2, writing: { size: 42, font: PEN, max: 430, rows: 3 }, ink: span(2.8 + i * 0.6, 0.6),
      })),
      { text: milestone.chungket[0]!.ke, x: 270, y: 1150, deg: -2, writing: { size: 62, max: 560, rows: 2, lead: 1.1 }, ink: [4, 4.8] },
    ],
    hearts: [],
    logo: { x: 830, y: 1246, w: 190 },
  };

  const slides = plan.album ? [cover, ...mids, plan.dark ? duel : secret] : [cover, ...mids, numbers, comment, finish];
  joins.forEach((card, i) => {
    slides[i]!.cards.unshift(card);
    slides[i + 1]!.cards.unshift({ ...card, cx: card.cx - SLIDE_W });
  });
  return slides;
}

function date(day: Date): string {
  return [day.getDate(), day.getMonth() + 1, day.getFullYear() % 100].map((n) => String(n).padStart(2, "0")).join(".");
}

/** Rows of the numbers slide. The lower two start right of the print on the left join. */
const STAT_SPOTS = [
  { x: 64, y: 78, deg: -3 },
  { x: 300, y: 488, deg: 2 },
  { x: 290, y: 900, deg: -2 },
];

type Place = Pick<Card, "kind" | "cx" | "cy" | "w" | "deg">;

/** The cover photo comes first in the list; with three it is the middle one. */
function coverCards(count: number): Place[] {
  if (count < 2) return [{ kind: "square", cx: 540, cy: 398, w: 584, deg: -2 }];
  if (count < 3)
    return [
      { kind: "tall", cx: 300, cy: 392, w: 424, deg: -3 },
      { kind: "tall", cx: 776, cy: 404, w: 424, deg: 2.5 },
    ];
  return [
    { kind: "tall", cx: 534, cy: 396, w: 308, deg: 1 },
    { kind: "tall", cx: 868, cy: 348, w: 308, deg: -1.5 },
    { kind: "tall", cx: 200, cy: 318, w: 308, deg: -1.5 },
  ];
}

function midCards(count: number, flip: boolean): { cards: Place[]; note: { x: number; y: number }; mark?: { x: number; y: number } } {
  if (count < 3)
    return flip
      ? {
          cards: [
            { kind: "square", cx: 330, cy: 392, w: 540, deg: -4 },
            { kind: "square", cx: 560, cy: 1000, w: 440, deg: 5 },
          ],
          note: { x: 660, y: 110 },
          mark: { x: 800, y: 700 },
        }
      : {
          cards: [
            { kind: "square", cx: 742, cy: 400, w: 560, deg: 5 },
            { kind: "square", cx: 496, cy: 1010, w: 440, deg: -6 },
          ],
          note: { x: 58, y: 96 },
          mark: { x: 768, y: 786 },
        };
  if (count < 4)
    return flip
      ? {
          cards: [
            { kind: "square", cx: 300, cy: 316, w: 450, deg: -4 },
            { kind: "square", cx: 760, cy: 770, w: 400, deg: 4 },
            { kind: "square", cx: 430, cy: 1040, w: 400, deg: -5 },
          ],
          note: { x: 620, y: 96 },
        }
      : {
          cards: [
            { kind: "square", cx: 760, cy: 306, w: 450, deg: 4 },
            { kind: "square", cx: 440, cy: 790, w: 400, deg: -5 },
            { kind: "square", cx: 790, cy: 960, w: 380, deg: 3 },
          ],
          note: { x: 58, y: 96 },
        };
  const side = flip ? -1 : 1;
  const x = (at: number) => (flip ? 1080 - at : at);
  return {
    cards: [
      { kind: "square", cx: x(748), cy: 264, w: 370, deg: 4 * side },
      { kind: "square", cx: x(424), cy: 690, w: 360, deg: -4 * side },
      { kind: "square", cx: x(806), cy: 716, w: 360, deg: 2 * side },
      { kind: "square", cx: 500, cy: 1120, w: 350, deg: 4 * side },
    ],
    note: { x: flip ? 640 : 58, y: 84 },
  };
}

/** Where the visitor can tap to change a line, in % of the slide. */
export type Tap = { key: string; part: number; text: string; left: number; top: number; width: number; height: number };

export function tapsOf(slide: Slide): Tap[] {
  const at = (key: string, part: number, text: string, x: number, y: number, w: number, h: number): Tap => ({
    key,
    part,
    text,
    left: (x / SLIDE_W) * 100,
    top: (y / SLIDE_H) * 100,
    width: (w / SLIDE_W) * 100,
    height: (h / SLIDE_H) * 100,
  });
  return [
    ...slide.notes.flatMap((note) =>
      note.key
        ? [at(note.key, note.part ?? 0, note.text, note.writing.align === "right" ? note.x - note.writing.max : note.x - 10, note.y - 20, note.writing.max + 20, note.writing.size * (note.writing.lead ?? 1.12) * note.writing.rows + 40)]
        : []
    ),
    ...slide.cards.flatMap((card) => {
      if (!card.key) return [];
      // The white foot of the print, turned with it.
      const box = cardBox(card.kind, card.w);
      const foot = box.h - box.py - box.ph;
      const turn = (card.deg * Math.PI) / 180;
      const down = box.h / 2 - foot / 2;
      const cx = card.cx - Math.sin(turn) * down;
      const cy = card.cy + Math.cos(turn) * down;
      return [at(card.key, 0, "", cx - box.w / 2, cy - foot / 2, box.w, foot)];
    }),
  ];
}
