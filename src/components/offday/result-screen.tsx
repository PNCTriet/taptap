"use client";

import { useState } from "react";
import type { OffdaySpot } from "@/data/offday/animals";
import { silhouetteSrc, stickerSrc } from "@/data/offday/stickers";
import type { OffdayDrawing } from "@/lib/offday/state";
import { OdLogo, OdPill, type T } from "./ink";

interface ResultScreenProps {
  animal: OffdaySpot;
  drawing: OffdayDrawing;
  count: string;
  t: T;
  onContinue: () => void;
  onRetake?: () => void;
  notice?: string | null;
}

export function ResultScreen({ animal, drawing, count, t, onContinue, onRetake, notice }: ResultScreenProps) {
  const [flipped, setFlipped] = useState(false);
  const photo = drawing.photoDataUrl ?? drawing.dataUrl;
  const mask = drawing.filterId === "mask";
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
        {mask ? null : (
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
          <OdPill className="od-result-flip" onClick={() => setFlipped(true)}>
            {t({ en: "Flip", vi: "Lật thẻ" })}
          </OdPill>
        </>
      )}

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
