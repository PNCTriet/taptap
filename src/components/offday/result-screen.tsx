"use client";

import { useState } from "react";
import type { OffdaySpot } from "@/data/offday/animals";
import { silhouetteSrc, stickerSrc } from "@/data/offday/stickers";
import { SaveDialog, type SaveJob } from "@/features/offday/carousel/save-dialog";
import { loadAnimalArt } from "@/lib/offday/animal-art";
import { loadHandFont } from "@/lib/offday/canvas-kit";
import { liveFrame, loadLivePhoto } from "@/lib/offday/live-photo";
import { cutPerson } from "@/lib/offday/person-segment";
import { loadShots } from "@/lib/offday/shots-store";
import type { OffdayDrawing } from "@/lib/offday/state";
import { isTemplate, loadTemplateArt, paintTemplate } from "@/lib/offday/templates";
import { OdLogo, OdPill, type Lang, type T } from "./ink";

/** The template picture as a moving clip: the animal rocks, the photo plays its last second. */
async function templateJob(animal: OffdaySpot, drawing: OffdayDrawing, place: number | null, lang: Lang): Promise<SaveJob | null> {
  const id = drawing.filterId;
  const shots = await loadShots(animal.id);
  if (!isTemplate(id) || !shots?.photos.length) return null;
  const [art, live, person] = await Promise.all([
    loadTemplateArt(loadAnimalArt(animal.id)),
    loadLivePhoto(shots),
    id === "cover" ? cutPerson(shots.photos[0]!) : null,
    loadHandFont(),
  ]);
  const info = { name: animal.short[lang], at: new Date(drawing.createdAt), place, locale: lang };
  return {
    stem: `offday-${animal.id}`,
    paints: [
      (ctx, t) => {
        // A cut-out person sits on top of the photo, so that photo has to hold still.
        const photos = id === "booth" ? live.photos : [person ? live.photos[0]! : liveFrame(live, t)];
        paintTemplate(ctx, id, art, info, photos, t, person);
      },
    ],
  };
}

interface ResultScreenProps {
  animal: OffdaySpot;
  drawing: OffdayDrawing;
  count: string;
  /** 1-based position among the enclosures, null for a hidden spot. */
  place: number | null;
  lang: Lang;
  t: T;
  onContinue: () => void;
  onRetake?: () => void;
  notice?: string | null;
}

export function ResultScreen({ animal, drawing, count, place, lang, t, onContinue, onRetake, notice }: ResultScreenProps) {
  const [flipped, setFlipped] = useState(false);
  const photo = drawing.photoDataUrl ?? drawing.dataUrl;
  const mask = drawing.filterId === "mask";
  const template = isTemplate(drawing.filterId);
  const [job, setJob] = useState<SaveJob | null>(null);
  const [preparing, setPreparing] = useState(false);
  const save = async () => {
    setPreparing(true);
    try {
      setJob(await templateJob(animal, drawing, place, lang));
    } finally {
      setPreparing(false);
    }
  };
  const heading =
    count.startsWith("1/")
      ? t({ en: "You finished your first break!", vi: "Bạn đã hoàn thành chặng nghỉ đầu tiên!" })
      : t({ en: `You finished this stop · ${count}`, vi: `Bạn đã xong chặng này · ${count}` });

  return (
    <section className="od-ink od-result" aria-label={t(animal.name)}>
      <OdLogo />
      <h1>{heading}</h1>
      <button type="button" className="od-result-card" onClick={() => setFlipped(true)} aria-label={t({ en: "See a fun fact", vi: "Xem một điều thú vị" })}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="shot" data-testid="od-photo-result" src={photo} alt={t(animal.name)} />
        {mask || template ? null : (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="od-ink-sticker badge" src={stickerSrc(animal.id)} alt="" width={92} height={92} />
        )}
      </button>
      {notice ? <p role="status">{notice}</p> : null}
      {flipped ? null : (
        <>
          <div className="od-result-actions">
            <OdPill onClick={onRetake ?? onContinue}>{t({ en: "Retake", vi: "Chụp lại" })}</OdPill>
            <OdPill yellow onClick={onContinue}>
              {t({ en: "Continue", vi: "Tiếp tục" })}
            </OdPill>
          </div>
          {template ? (
            <div className="od-result-more">
              <OdPill onClick={() => setFlipped(true)}>{t({ en: "Flip", vi: "Lật thẻ" })}</OdPill>
              <OdPill onClick={() => void save()} disabled={preparing} data-testid="od-template-save">
                {t({ en: "Save for IG", vi: "Lưu đăng IG" })}
              </OdPill>
            </div>
          ) : (
            <OdPill className="od-result-flip" onClick={() => setFlipped(true)}>
              {t({ en: "Flip", vi: "Lật thẻ" })}
            </OdPill>
          )}
        </>
      )}

      {job ? <SaveDialog job={job} locale={lang} onClose={() => setJob(null)} /> : null}

      {flipped ? (
        <div className={`od-fact${mask ? " is-plain" : ""}`} role="dialog" aria-modal="true" aria-label={t(animal.name)}>
          <div className="od-fact-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={silhouetteSrc(animal.id)} alt="" />
            <p>{t(animal.fact)}</p>
          </div>
          {mask ? (
            <div className="od-result-actions">
              <OdPill onClick={onRetake ?? onContinue}>{t({ en: "Retake", vi: "Chụp lại" })}</OdPill>
              <OdPill yellow onClick={onContinue}>
                {t({ en: "Continue", vi: "Tiếp tục" })}
              </OdPill>
            </div>
          ) : (
            <OdPill yellow onClick={() => setFlipped(false)}>
              {t({ en: "Back", vi: "Quay lại" })}
            </OdPill>
          )}
        </div>
      ) : null}
    </section>
  );
}
