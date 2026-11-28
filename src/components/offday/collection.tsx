"use client";

import { useEffect, useState } from "react";
import { ANIMALS, getAnimal } from "@/data/offday/animals";
import { isBlankDrawing } from "@/lib/offday/drawing";
import { pickMotion } from "@/lib/offday/map";
import type { OffdayState } from "@/lib/offday/state";
import type { LocalizedText } from "@/types/domain";

interface CollectionProps {
  state: OffdayState;
  t: (text: LocalizedText) => string;
  onBack: () => void;
}

const SLIDE_MS = 2000;

/** Collection: carousel (~2s per drawing, Skip) then a 3-column grid, as in demo-v5 page 14. */
export function Collection({ state, t, onBack }: CollectionProps) {
  const ids = state.order.filter((id) => state.drawings[id] && getAnimal(id));
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<"carousel" | "grid">(ids.length === 0 ? "grid" : "carousel");

  useEffect(() => {
    if (mode !== "carousel") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMode("grid");
      return;
    }
    const id = window.setTimeout(() => {
      if (index >= ids.length - 1) setMode("grid");
      else setIndex(index + 1);
    }, SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [mode, index, ids.length]);

  const header = (
    <header className="od-col-head">
      <h1 className="od-h2" style={{ fontSize: 26 }}>{t({ en: "Collection", vi: "Bộ sưu tập" })}</h1>
      <p className="od-sub" style={{ marginTop: 4 }}>{t({ en: "Every stroke is yours", vi: "Từng nét vẽ của bạn" })}</p>
    </header>
  );

  if (mode === "carousel" && ids.length > 0) {
    const id = ids[Math.min(index, ids.length - 1)]!;
    const animal = getAnimal(id)!;
    const d = state.drawings[id]!;
    return (
      <section className="od-screen" aria-live="polite">
        {header}
        <div className="od-carousel">
          <div key={id} className="od-car-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.dataUrl} alt={t(animal.name)} className={`od-m-${pickMotion(id)}`} />
          </div>
          <div className="od-car-name">{t(animal.name)}</div>
          <div className="od-car-count">{index + 1} / {ids.length}</div>
          <div className="od-car-dots" aria-hidden>
            {ids.map((x, i) => (
              <span key={x} className={i === index ? "on" : i < index ? "done" : ""} />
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
      {ids.length === 0 ? (
        <p className="od-sub" style={{ textAlign: "center", marginTop: 40 }}>
          {t({ en: "No drawings yet. Tap the NFC tag at an enclosure to draw your first animal.", vi: "Chưa có bức vẽ nào. Chạm thẻ NFC ở chuồng để vẽ con vật đầu tiên." })}
        </p>
      ) : (
        <ul className="od-grid3" style={{ listStyle: "none", padding: 0 }}>
          {ids.map((id, i) => {
            const animal = getAnimal(id)!;
            const d = state.drawings[id]!;
            const blank = isBlankDrawing(d.dataUrl);
            return (
              <li key={id} className="od-cell" style={{ animationDelay: `${i * 70}ms` }}>
                <div className={`od-cell-frame${blank ? " empty" : ""}`}>
                  {blank ? (
                    animal.guidePaths.length > 0 ? (
                    <svg viewBox="0 0 512 512" aria-hidden>
                      <g fill="none" stroke="#111" strokeWidth={16} strokeLinecap="round" strokeLinejoin="round">
                        {animal.guidePaths.map((p, k) => (
                          <path key={k} d={p} />
                        ))}
                      </g>
                    </svg>
                    ) : null
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.dataUrl} alt={t(animal.name)} />
                  )}
                </div>
                <span>{t(animal.short)}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="od-caption" style={{ marginTop: 18 }}>
        {t({ en: `${ids.length} of ${ANIMALS.length} enclosures drawn`, vi: `Đã vẽ ${ids.length} / ${ANIMALS.length} chuồng` })}
      </p>
      <div className="od-spacer" />
      <button type="button" className="od-btn accent block" style={{ marginTop: 16 }} onClick={onBack}>
        {t({ en: "Back to map", vi: "Về bản đồ" })}
      </button>
    </section>
  );
}
