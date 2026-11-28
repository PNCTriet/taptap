"use client";

import { useEffect, useState } from "react";
import { findOffDayAnimal, OFFDAY_ANIMALS } from "@/features/offday/animals";
import { hasInk, type Drawing } from "@/features/offday/drawing";
import type { LocalizedText } from "@/types/domain";
import { DrawingSvg } from "./drawing-svg";

interface CollectionProps {
  drawings: Drawing[];
  t: (text: LocalizedText) => string;
  /** Skip the carousel (e.g. returning from sign-in). */
  startInGrid?: boolean;
  onScanNext: () => void;
  onHome: () => void;
}

const SLIDE_MS = 2000;

export function Collection({ drawings, t, startInGrid, onScanNext, onHome }: CollectionProps) {
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<"carousel" | "grid">(startInGrid || drawings.length === 0 ? "grid" : "carousel");

  useEffect(() => {
    if (mode !== "carousel") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMode("grid");
      return;
    }
    const id = window.setTimeout(() => {
      if (index >= drawings.length - 1) setMode("grid");
      else setIndex(index + 1);
    }, SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [mode, index, drawings.length]);

  const header = (
    <header className="od-col-head">
      <h1 className="od-h2" style={{ fontSize: 26 }}>{t({ en: "Collection", vi: "Bộ sưu tập" })}</h1>
      <p className="od-sub" style={{ marginTop: 4 }}>{t({ en: "Every stroke is yours", vi: "Từng nét vẽ của bạn" })}</p>
    </header>
  );

  if (drawings.length === 0) {
    return (
      <section className="od-screen">
        {header}
        <div className="od-empty">
          <div className="ring" aria-hidden>
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.5" strokeLinecap="round"><path d="M4 20c4-1 7-4 9-7l3-3 2 2-3 3c-3 2-6 5-7 9" /><path d="M14 8l2-2 2 2-2 2" /></svg>
          </div>
          <p className="od-sub" style={{ maxWidth: 260 }}>
            {t({ en: "No drawings yet. Tap the NFC tag at an enclosure to draw your first animal.", vi: "Chưa có bức vẽ nào. Chạm thẻ NFC ở chuồng để vẽ con vật đầu tiên." })}
          </p>
        </div>
        <button type="button" className="od-btn accent block" onClick={onScanNext}>{t({ en: "Scan NFC", vi: "Quét NFC" })}</button>
      </section>
    );
  }

  if (mode === "carousel") {
    const d = drawings[Math.min(index, drawings.length - 1)]!;
    const animal = findOffDayAnimal(d.animalId)!;
    return (
      <section className="od-screen" aria-live="polite">
        {header}
        <div className="od-carousel">
          <div key={d.animalId} className="od-car-card">
            <DrawingSvg strokes={d.strokes} className={`od-m-${animal.motion}`} label={t(animal.name)} />
          </div>
          <div className="od-car-name">{t(animal.name)}</div>
          <div className="od-car-count">{index + 1} / {drawings.length}</div>
          <div className="od-car-dots" aria-hidden>
            {drawings.map((x, i) => (
              <span key={x.animalId} className={i === index ? "on" : i < index ? "done" : ""} />
            ))}
          </div>
          <button type="button" className="od-btn od-car-skip" onClick={() => setMode("grid")}>
            {t({ en: "Skip", vi: "Bỏ qua" })}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="od-screen scroll">
      {header}
      <ul className="od-grid3" style={{ listStyle: "none", padding: 0 }}>
        {drawings.map((d, i) => {
          const animal = findOffDayAnimal(d.animalId)!;
          const ink = hasInk(d);
          return (
            <li key={d.animalId} className="od-cell" style={{ animationDelay: `${i * 70}ms` }}>
              <div className={`od-cell-frame${ink ? "" : " empty"}`}>
                {ink ? (
                  <DrawingSvg strokes={d.strokes} weight={1.25} label={t(animal.name)} />
                ) : animal.guide ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={animal.guide} alt="" />
                ) : null}
              </div>
              <span>{t(animal.short)}</span>
            </li>
          );
        })}
      </ul>
      <p className="od-caption" style={{ marginTop: 18 }}>
        {t({ en: `${drawings.length} of ${OFFDAY_ANIMALS.length} enclosures drawn`, vi: `Đã vẽ ${drawings.length} / ${OFFDAY_ANIMALS.length} chuồng` })}
      </p>
      <div className="od-spacer" />
      <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
        <button type="button" className="od-btn accent block" onClick={onScanNext}>
          {t({ en: "Scan the next enclosure", vi: "Quét chuồng tiếp theo" })}
        </button>
        <button type="button" className="od-btn block" onClick={onHome}>
          {t({ en: "Home", vi: "Màn chính" })}
        </button>
      </div>
    </section>
  );
}
