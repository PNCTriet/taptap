/** Loads everything the wrap draws, from the photos on this phone. */
import { ANIMALS, getEgg, getSpot } from "@/data/offday/animals";
import { ANIMAL_IDS, stickerSrc } from "@/data/offday/stickers";
import { mixRoll, planWrap, type WrapPlan } from "@/features/offday/carousel/plan";
import { recapStats, tourSeconds } from "@/features/offday/wrapped/paint";
import type { OffdayTour } from "@/features/offday/wrapped/tour";
import { loadHandFont, loadPicture, type Picture } from "@/lib/offday/canvas-kit";
import { loadLivePhoto, type LivePhoto } from "@/lib/offday/live-photo";
import { loadShots, type StationShots } from "@/lib/offday/shots-store";
import type { OffdayState } from "@/lib/offday/state";

export type WrapStop = { id: string; at: Date; name: { en: string; vi: string }; live: LivePhoto };

/** One picture on the film: a photo, or a drawing where the visitor took few photos. */
export type RollPicture = { pic: Picture; live?: LivePhoto; drawn?: boolean };

export type WrapScene = {
  plan: WrapPlan;
  stops: Record<string, WrapStop>;
  /** What the film rows show, in order, over and over. */
  roll: RollPicture[];
  logo: Picture | null;
  /** The stop whose photo is on the cover. */
  coverId: string | null;
  day: Date;
  stats: (u: number) => { km: string; time: string; pens: string };
};

export async function loadWrapScene(state: OffdayState, tour: OffdayTour): Promise<WrapScene> {
  const order = tour.order.filter((id) => getSpot(id));
  const plan = planWrap(order);
  const stops: Record<string, WrapStop> = {};
  const used = plan.mids.flat();
  const [, logo, drawings] = await Promise.all([
    loadHandFont(),
    loadPicture("/offday/wrap/logo.png"),
    Promise.all([...ANIMAL_IDS].sort((a, b) => Number(used.includes(b)) - Number(used.includes(a))).slice(0, 8).map((id) => loadPicture(stickerSrc(id)))),
    Promise.all(
      used.map(async (id) => {
        const drawing = state.drawings[id]!;
        // Photos from before this version have no plain copy: use the finished picture.
        const own: StationShots = (await loadShots(id)) ?? { photos: [drawing.photoDataUrl ?? drawing.dataUrl], burst: [] };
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
    // Hidden spots are not enclosures, so they stay out of "n/12".
    const pens = `${Math.round(tour.order.filter((id) => !getEgg(id)).length * u)}/${ANIMALS.length}`;
    return { km: s.km.replace(" ", ""), time: `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`, pens };
  };
  const live = used.map((id) => stops[id]!.live);
  const roll = mixRoll(
    live.flatMap(rollOf),
    drawings.filter((pic): pic is Picture => pic !== null).map((pic) => ({ pic, drawn: true }))
  );
  return { plan, stops, roll, logo, coverId: firstCover(used, stops), day, stats };
}

/** A stop's photos, plus two moments from the second before the shutter. */
export function rollOf(live: LivePhoto): RollPicture[] {
  const { photos, burst } = live;
  const extra = burst.length > 3 ? [burst[0]!, burst[Math.floor(burst.length / 2)]!] : [];
  return [...photos.map((pic, i) => (i === 0 && photos.length === 1 ? { pic, live } : { pic })), ...extra.map((pic) => ({ pic }))];
}

/** The photobooth stop when there is one: its photos are the closest to people's faces. */
export function firstCover(ids: string[], stops: Record<string, Pick<WrapStop, "live">>): string | null {
  return ids.find((id) => (stops[id]?.live.photos.length ?? 0) > 1) ?? ids[0] ?? null;
}

const COVER_KEY = "taptap_offday_cover_v1";

/** The cover photo the visitor picked, kept for when they come back to the wrap. */
export function readCover(stops: string[]): string | null {
  try {
    const id = window.localStorage.getItem(COVER_KEY);
    return id && stops.includes(id) ? id : null;
  } catch {
    return null;
  }
}

export function saveCover(id: string): void {
  try {
    window.localStorage.setItem(COVER_KEY, id);
  } catch {
    /* storage blocked: the choice lasts until the wrap closes */
  }
}
