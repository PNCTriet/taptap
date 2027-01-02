/** Loads everything the wrap draws, from the photos on this phone. */
import { getSpot } from "@/data/offday/animals";
import { ANIMAL_IDS } from "@/data/offday/stickers";
import { planWrap, type WrapPlan } from "@/features/offday/carousel/plan";
import type { OffdayTour } from "@/features/offday/wrapped/tour";
import { loadPicture, type Picture } from "@/lib/offday/canvas-kit";
import { loadInstaxFonts, type Look } from "@/lib/offday/instax";
import { loadLivePhoto, type LivePhoto } from "@/lib/offday/live-photo";
import { loadShots, type StationShots } from "@/lib/offday/shots-store";
import type { OffdayState } from "@/lib/offday/state";
import { loadTrack } from "@/lib/offday/track";
import type { WrapNotes } from "@/lib/offday/wrap-notes";
import { chooseWords, nameIn, wrapFacts, wrapSpots, type WrapFacts, type WrapWords } from "@/lib/offday/wrap-words";

type Locale = "en" | "vi";
export type WrapStop = { id: string; at: Date; live: LivePhoto };

/** A picture that is not a stop's main photo: another shot from there, a closer look at it, or Nhi's animal drawing. */
export type Extra = { pic: Picture; id: string; look: Look };

/** What the phone holds. Loaded once, then arranged again whenever the visitor changes something. */
export type WrapPhotos = {
  order: string[];
  stops: Record<string, WrapStop>;
  extras: Extra[];
  animals: Record<string, Picture>;
  /** The same animals as solid black shapes. */
  shadows: Record<string, Picture>;
  logo: Picture | null;
  day: Date;
  facts: (notes: WrapNotes) => WrapFacts;
};

export type WrapScene = WrapPhotos & { plan: WrapPlan; words: WrapWords; coverId: string | null; finalists: string[] };

export async function loadWrapPhotos(state: OffdayState, tour: OffdayTour): Promise<WrapPhotos> {
  const order = tour.order.filter((id) => getSpot(id));
  const stops: Record<string, WrapStop> = {};
  const animals: Record<string, Picture> = {};
  const shadows: Record<string, Picture> = {};
  const [, logo] = await Promise.all([
    loadInstaxFonts(),
    loadPicture("/offday/wrap/logo.png"),
    Promise.all(
      [...ANIMAL_IDS, "honghac", "tuongech"].map(async (id) => {
        const [pic, shadow] = await Promise.all([loadPicture(`/offday/wrap/thu/${id}.svg`), loadPicture(`/offday/wrap/thu/${id}-bong.webp`)]);
        if (pic) animals[id] = pic;
        if (shadow) shadows[id] = shadow;
      })
    ),
    Promise.all(
      order.map(async (id) => {
        const drawing = state.drawings[id]!;
        // Photos from before this version have no plain copy: use the finished picture.
        const own: StationShots = (await loadShots(id)) ?? { photos: [drawing.photoDataUrl ?? drawing.dataUrl], burst: [] };
        stops[id] = { id, at: new Date(drawing.createdAt), live: await loadLivePhoto(own) };
      })
    ),
  ]);
  const startedAt = loadTrack()?.startedAt ?? null;
  const walk = { km: tour.source === "gps" ? tour.distanceMeters / 1000 : null, startedAt };
  return {
    order,
    stops,
    extras: extrasOf(order, stops, animals),
    animals,
    shadows,
    logo,
    day: order.length ? stops[order[0]!]!.at : new Date(),
    facts: (notes) => wrapFacts(state, notes, walk),
  };
}

/** Other shots from the visit first, then closer looks, then drawings: visited animals before the ones still waiting. */
export function extrasOf(order: string[], stops: Record<string, Pick<WrapStop, "live">>, animals: Record<string, Picture>): Extra[] {
  const shots = order.flatMap((id): Extra[] => {
    const { photos, burst } = stops[id]!.live;
    const moments = burst.length > 3 ? [burst[0]!] : [];
    return [...photos.slice(1), ...moments].map((pic) => ({ pic, id, look: "photo" }));
  });
  const close = order.flatMap((id): Extra[] => (stops[id]!.live.photos[0] ? [{ pic: stops[id]!.live.photos[0]!, id, look: "close" }] : []));
  const ids = [...order.filter((id) => animals[id]), ...Object.keys(animals).filter((id) => !order.includes(id))];
  return [...shots, ...close, ...ids.map((id): Extra => ({ pic: animals[id]!, id, look: "drawn" }))];
}

/** The photobooth stop when there is one: its photos are the closest to people's faces. */
export function firstCover(ids: string[], stops: Record<string, Pick<WrapStop, "live">>): string | null {
  return ids.find((id) => (stops[id]?.live.photos.length ?? 0) > 1) ?? ids[0] ?? null;
}

export function arrange(photos: WrapPhotos, notes: WrapNotes, locale: Locale, album = false): WrapScene {
  const coverId = notes.cover && photos.order.includes(notes.cover) ? notes.cover : firstCover(photos.order, photos.stops);
  const plan = planWrap(photos.order, coverId, album, album && notes.finalists.length === 2);
  const finalists = notes.finalists;
  const words = chooseWords(wrapSpots(photos.order, plan.mids.length, album), photos.facts(notes), notes, locale);
  return { ...photos, coverId, plan, words, finalists };
}

/** The small text under an extra print. */
export function extraLabel(extra: Extra, order: string[], locale: Locale): string {
  const name = nameIn(extra.id, locale) ?? "";
  if (extra.look !== "drawn" || order.includes(extra.id)) return name;
  return locale === "vi" ? `hẹn ${name}\nbữa sau` : `next time,\n${name}`;
}

