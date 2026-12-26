"use client";

import { ANIMALS, getAnimal, type OffdayAnimal } from "@/data/offday/animals";
import { stickerSrc } from "@/data/offday/stickers";
import { OdLogo, OdPill } from "@/components/offday/ink";
import { wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import { isBlankDrawing } from "@/lib/offday/drawing";
import type { OffdayDrawing, OffdayState } from "@/lib/offday/state";

/** Recap screen 2: souvenir photo card with yellow animal stickers. */
export function CollectionScreen({
  state,
  locale,
  onReplay,
  onNext,
  onDownload,
}: {
  state: OffdayState;
  locale: WrappedLocale;
  onReplay: () => void;
  onNext: () => void;
  onDownload: () => void;
}) {
  const copy = wrappedCopy(locale);
  const drawn = state.order
    .map((id) => {
      const animal = getAnimal(id);
      const drawing = state.drawings[id];
      if (!animal || !drawing || (!drawing.photoDataUrl && isBlankDrawing(drawing.dataUrl))) return null;
      return { animal, drawing };
    })
    .filter((item): item is { animal: OffdayAnimal; drawing: OffdayDrawing } => item !== null);
  const hero = drawn[0];
  const caption =
    locale === "vi"
      ? `${drawn.length}/${ANIMALS.length} chuồng · kỷ niệm Off Day`
      : `${drawn.length}/${ANIMALS.length} enclosures · an Off Day souvenir`;

  return (
    <div className="od-ink od-recap" data-testid="wrapped-collection">
      <div className="od-recap-head">
        <OdLogo />
      </div>
      <div className="od-recap-frame">
        {hero ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="hero" src={hero.drawing.photoDataUrl ?? hero.drawing.dataUrl} alt={hero.animal.name[locale]} />
        ) : (
          <p className="od-recap-caption">{copy.emptyDrawings}</p>
        )}
        {drawn.slice(0, 6).map((item, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={item.animal.id}
            className="od-ink-sticker"
            src={stickerSrc(item.animal.id)}
            alt=""
            style={{
              position: "absolute",
              width: 64,
              height: 64,
              left: i % 2 === 0 ? 8 : undefined,
              right: i % 2 === 1 ? 8 : undefined,
              top: 16 + Math.floor(i / 2) * 78,
              transform: `rotate(${i % 2 ? 12 : -12}deg)`,
            }}
          />
        ))}
      </div>
      <p className="od-recap-caption">{caption}</p>
      <div className="od-recap-bar">
        <button type="button" className="od-recap-icon" aria-label={copy.replay} onClick={onReplay}>
          ←
        </button>
        <OdPill yellow onClick={onNext}>
          {copy.next}
        </OdPill>
        <OdPill onClick={onDownload}>{copy.download}</OdPill>
      </div>
    </div>
  );
}
