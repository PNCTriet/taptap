"use client";

import type { OffdaySpot } from "@/data/offday/animals";
import { saveShots } from "@/lib/offday/shots-store";
import type { OffdayDrawing } from "@/lib/offday/state";
import { addTaken } from "@/lib/offday/wrap-notes";
import type { LocalizedText } from "@/types/domain";
import { PhotoStudio, type PhotoShot } from "./photo-studio";

type Lang = "en" | "vi";

/**
 * The visit at an enclosure or easter egg: take a photo with the template this stop opens, or one of three filters.
 */
export function PhotoStop({
  spot,
  place,
  met,
  lang,
  onLang,
  onCancel,
  onSubmit,
}: {
  spot: OffdaySpot;
  place: number | null;
  met: number;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onCancel: () => void;
  onSubmit: (id: string, drawing: OffdayDrawing, film: string | null) => void;
}) {
  const name: LocalizedText = spot.name;
  return (
    <PhotoStudio
      animalId={spot.id}
      animalName={name}
      shortName={spot.short}
      place={place}
      met={met}
      lang={lang}
      onLang={onLang}
      onCancel={onCancel}
      onConfirm={async (shot: PhotoShot) => {
        addTaken(spot.id, shot.selfie, shot.secs);
        // The next screens read the photo back from the phone. A stuck store must not hold the visitor here.
        await Promise.race([
          saveShots(spot.id, { photos: shot.photos, burst: shot.burst }),
          new Promise((resolve) => window.setTimeout(resolve, 1500)),
        ]);
        onSubmit(spot.id, {
          dataUrl: shot.dataUrl,
          photoDataUrl: shot.dataUrl,
          filterId: shot.mode,
          frame: shot.mode === "frame" || shot.mode === "mask",
          durationSec: 1,
          autoSubmit: false,
          createdAt: new Date().toISOString(),
        }, shot.film);
      }}
    />
  );
}
