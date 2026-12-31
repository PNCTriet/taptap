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
  day: Date;
  stats: (u: number) => { km: string; time: string; pens: string };
};

type Loaded = { scene: WrapScene; shots: Record<string, StationShots> };

/** Without the cut-out person, so the wrap shows at once. `findPerson` follows. */
export async function loadWrapScene(state: OffdayState, tour: OffdayTour): Promise<Loaded> {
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
  return { scene: { plan, stops, seamArt, logo, stars, walker, person: null, day, stats }, shots };
}

async function drawnArt(id: string): Promise<AnimalArt | null> {
  const pic = await loadPicture(stickerSrc(id));
  return pic ? { ...pic, id, size: { w: 380, h: 380 }, photo: false } : null;
}

/** Looks through the first few photos for the best cut-out: big, and not sliced by the side of the photo. */
export async function findPerson({ scene, shots }: Loaded): Promise<Picture | null> {
  let best: { cut: PersonCut; score: number } | null = null;
  for (const id of scene.plan.mids.flat().slice(0, 4)) {
    const src = shots[id]?.photos[0];
    const cut = src ? await cutPerson(src) : null;
    if (!cut) continue;
    const { x, w, h } = cut.box;
    const sliced = x < 0.01 || x + w > 0.99;
    const score = w * h * (sliced ? 0.3 : 1);
    if (!best || score > best.score) best = { cut, score };
  }
  return best ? stickerCut(best.cut) : null;
}
