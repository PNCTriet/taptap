/** Loads everything the wrap draws, from the photos on this phone. */
import { getSpot } from "@/data/offday/animals";
import { stickerSrc } from "@/data/offday/stickers";
import { planWrap, type WrapPlan } from "@/features/offday/carousel/plan";
import { recapStats, tourSeconds } from "@/features/offday/wrapped/paint";
import type { OffdayTour } from "@/features/offday/wrapped/tour";
import { loadAnimalArt, type AnimalArt } from "@/lib/offday/animal-art";
import { loadHandFont, loadPicture, type Picture } from "@/lib/offday/canvas-kit";
import { loadLivePhoto, type LivePhoto } from "@/lib/offday/live-photo";
import { cutPerson, stickerCut, type PersonCut } from "@/lib/offday/person-segment";
import { loadShots, type StationShots } from "@/lib/offday/shots-store";
import type { OffdayState } from "@/lib/offday/state";

export type WrapStop = { id: string; at: Date; name: { en: string; vi: string }; live: LivePhoto };

export type WrapScene = {
  plan: WrapPlan;
  stops: Record<string, WrapStop>;
  seamArt: (AnimalArt | null)[];
  logo: Picture | null;
  stars: Picture | null;
  walker: Picture | null;
  /** The visitor cut out of one of their photos, for the cover. */
  person: Picture | null;
  /** The stop whose photo is on the cover. */
  coverId: string | null;
  day: Date;
  stats: (u: number) => { km: string; time: string; pens: string };
};

export type LoadedWrap = { scene: WrapScene; shots: Record<string, StationShots> };

/** Without the cut-out person, so the wrap shows at once. `findCover` follows. */
export async function loadWrapScene(state: OffdayState, tour: OffdayTour): Promise<LoadedWrap> {
  const order = tour.order.filter((id) => getSpot(id));
  const plan = planWrap(order);
  const shots: Record<string, StationShots> = {};
  const stops: Record<string, WrapStop> = {};
  const used = plan.mids.flat();
  const [, logo, stars, walker, seamArt] = await Promise.all([
    loadHandFont(),
    loadPicture("/offday/wrap/logo.png"),
    loadPicture("/offday/wrap/stars.svg"),
    loadPicture(stickerSrc("capybara")),
    Promise.all(plan.seams.map((seam) => (seam ? (seam.drawn ? drawnArt(seam.id) : loadAnimalArt(seam.id)) : null))),
    Promise.all(
      used.map(async (id) => {
        const drawing = state.drawings[id]!;
        // Photos from before this version have no plain copy: use the finished picture.
        const own = (await loadShots(id)) ?? { photos: [drawing.photoDataUrl ?? drawing.dataUrl], burst: [] };
        shots[id] = own;
        stops[id] = { id, at: new Date(drawing.createdAt), name: getSpot(id)!.short, live: await loadLivePhoto(own) };
      })
    ),
  ]);
  // Without a GPS time, the photos' own clock beats the walking estimate.
  const times = used.map((id) => stops[id]!.at.getTime());
  const total = tour.seconds ?? Math.max(tourSeconds(tour), (Math.max(0, ...times) - Math.min(...times)) / 1000 || 0);
  const day = used.length ? stops[used[0]!]!.at : new Date();
  const stats = (u: number) => {
    const s = recapStats(tour, u);
    const minutes = Math.round((total * u) / 60);
    const pens = `${Math.round(tour.count * u)}/${s.pens.split("/")[1]}`;
    return { km: s.km.replace(" ", ""), time: `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`, pens };
  };
  return { scene: { plan, stops, seamArt, logo, stars, walker, person: null, coverId: used[0] ?? null, day, stats }, shots };
}

async function drawnArt(id: string): Promise<AnimalArt | null> {
  const pic = await loadPicture(stickerSrc(id));
  return pic ? { ...pic, id, size: { w: 380, h: 380 }, photo: false } : null;
}

/** Which photo the cover uses, and whether its people are cut out. `id` null means the app picks. */
export type CoverChoice = { id: string | null; cut: boolean };
export type Cover = { coverId: string | null; person: Picture | null };

/** One stop's people as a sticker, or null when nobody could be cut out. */
export async function cutCover({ shots }: LoadedWrap, id: string): Promise<Picture | null> {
  const src = shots[id]?.photos[0];
  const cut = src ? await cutPerson(src) : null;
  return cut ? stickerCut(cut) : null;
}

/** Looks through the first few photos for the best cut-out: big, whole, and with a face. */
export async function findCover({ scene, shots }: LoadedWrap): Promise<Cover> {
  let best: { id: string; cut: PersonCut; score: number } | null = null;
  for (const id of scene.plan.mids.flat().slice(0, 4)) {
    const src = shots[id]?.photos[0];
    const cut = src ? await cutPerson(src) : null;
    if (!cut) continue;
    const { x, y, w, h } = cut.box;
    const sliced = x < 0.01 || y < 0.01 || x + w > 0.99;
    const score = w * h * (sliced ? 0.3 : 1) * (cut.face ? 1 : 0.3);
    if (!best || score > best.score) best = { id, cut, score };
  }
  return best ? { coverId: best.id, person: stickerCut(best.cut) } : { coverId: scene.coverId, person: null };
}

const CHOICE_KEY = "taptap_offday_cover_v1";

/** The visitor's own choice, kept for when they come back to the wrap. */
export function readCoverChoice(stops: string[]): CoverChoice {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CHOICE_KEY) ?? "null") as Partial<CoverChoice> | null;
    return { id: saved?.id && stops.includes(saved.id) ? saved.id : null, cut: saved?.cut !== false };
  } catch {
    return { id: null, cut: true };
  }
}

export function saveCoverChoice(choice: CoverChoice): void {
  try {
    window.localStorage.setItem(CHOICE_KEY, JSON.stringify(choice));
  } catch {
    /* storage blocked: the choice lasts until the wrap closes */
  }
}
