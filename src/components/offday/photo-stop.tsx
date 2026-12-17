"use client";

import type { OffdaySpot } from "@/data/offday/animals";
import type { OffdayDrawing } from "@/lib/offday/state";
import type { LocalizedText } from "@/types/domain";
import { PhotoStudio, type PhotoShot } from "./photo-studio";
import { V2Stage } from "./v2";

type Lang = "en" | "vi";

/**
 * The visit at an enclosure or easter egg: take a pose photo or a collage.
 * There is no drawing board.
 */
export function PhotoStop({
  spot,
  lang,
  onLang,
  onCancel,
  onSubmit,
}: {
  spot: OffdaySpot;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onCancel: () => void;
  onSubmit: (id: string, drawing: OffdayDrawing) => void;
}) {
  const name: LocalizedText = spot.name;
  return (
    <V2Stage label={lang === "vi" ? name.vi : name.en}>
      <PhotoStudio
        animalId={spot.id}
        animalName={name}
        lang={lang}
        onLang={onLang}
        onCancel={onCancel}
        onConfirm={(shot: PhotoShot) => {
          onSubmit(spot.id, {
            dataUrl: shot.dataUrl,
            photoDataUrl: shot.dataUrl,
            filterId: shot.mode,
            frame: shot.mode === "pose",
            durationSec: 1,
            autoSubmit: false,
            createdAt: new Date().toISOString(),
          });
        }}
      />
    </V2Stage>
  );
}
