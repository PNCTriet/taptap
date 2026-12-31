/** How a visit is laid out on the wrap: a cover, one to three photo slides, and the finish. */
export const SLIDE_W = 1080;
export const SLIDE_H = 1350;
export const LOOP_S = 6;
export const FPS = 30;
const MID_MAX = 3;
/** Most photos on one slide. 3 x 6 holds all 12 enclosures and 6 hidden spots. */
const PER_SLIDE = 6;

export type WrapPlan = {
  slides: number;
  /** Station ids on each photo slide, in visit order. */
  mids: string[][];
};

export function planWrap(order: string[]): WrapPlan {
  const ids = order.slice(0, MID_MAX * PER_SLIDE);
  const count = Math.min(MID_MAX, ids.length);
  const mids: string[][] = [];
  for (let i = 0, from = 0; i < count; i++) {
    const take = Math.ceil((ids.length - from) / (count - i));
    mids.push(ids.slice(from, from + take));
    from += take;
  }
  return { slides: count + 2, mids };
}

/** Film rows behind the prints, top to bottom. */
export const ROWS = 4;
/** Frame width plus the gap to the next one, on the strip. */
export const FRAME_STEP = 394;
/** Where the circled frame starts on the last slide. */
export const PICK_X = 568;
/** Below this many different pictures the film repeats too visibly, so drawings fill in. */
const ROLL_MIN = 9;

/** Spreads the drawings evenly between the photos, so a short visit still fills the film. */
export function mixRoll<T>(photos: T[], drawings: T[]): T[] {
  const need = Math.min(drawings.length, Math.max(0, ROLL_MIN - photos.length));
  if (!need) return photos;
  const total = photos.length + need;
  const out: T[] = [];
  for (let i = 0, p = 0, d = 0; i < total; i++) {
    const drawingsDue = Math.floor(((i + 1) * need) / total);
    out.push(d < drawingsDue || p >= photos.length ? drawings[d++]! : photos[p++]!);
  }
  return out;
}

export type FilmFrame = { row: number; x: number; no: number; pick: number };

/** Every frame that touches a slide: its place on the strip, its number, and which picture of the roll it shows. */
export function framesOn(slide: number, slides: number, roll: number): FilmFrame[] {
  const left = slide * SLIDE_W;
  // The top row is shifted so that one of its frames lands inside the pencil circle.
  const top = ((slides - 1) * SLIDE_W + PICK_X) % FRAME_STEP;
  const perRow = Math.ceil((slides * SLIDE_W) / FRAME_STEP) + 1;
  const frames: FilmFrame[] = [];
  for (let row = 0; row < ROWS; row++) {
    const start = row === 0 ? top - FRAME_STEP : -[0, 290, 60, 210][row]!;
    for (let n = 0; n <= perRow; n++) {
      const x = start + n * FRAME_STEP;
      if (x + FRAME_STEP <= left || x >= left + SLIDE_W) continue;
      frames.push({ row, x, no: row * perRow + n + 1, pick: roll ? (n + row * Math.ceil(roll / ROWS) + row) % roll : -1 });
    }
  }
  return frames;
}

/** Counts up from 0 early in the loop, and shows the real number at both ends so the first frame works as a cover. */
export function countUp(t: number): number {
  if (t < 0.5 || t >= 2.3) return 1;
  const u = (t - 0.5) / 1.8;
  return 1 - Math.pow(1 - u, 3);
}
