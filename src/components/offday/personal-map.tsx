"use client";

import { ANIMALS } from "@/data/offday/animals";
import { isBlankDrawing } from "@/lib/offday/drawing";
import { cellPosition, enclosurePadPath, MAP_IMAGE, pickMotion } from "@/lib/offday/map";
import type { OffdayState } from "@/lib/offday/state";
import type { LocalizedText } from "@/types/domain";

interface PersonalMapProps {
  state: OffdayState;
  t: (text: LocalizedText) => string;
  onScan: () => void;
  onCollection: () => void;
}

/**
 * Minimal personal map (PR 1): Thư's illustrated map-v3 with each drawing
 * placed on its enclosure cell (gentle idle motion) and dashed outlines for
 * undrawn cells. Pan/zoom, nearest suggestion, animal list and directions
 * arrive with PR 2.
 */
export function PersonalMap({ state, t, onScan, onCollection }: PersonalMapProps) {
  const count = state.order.filter((id) => state.drawings[id]).length;
  return (
    <section className="od-screen" aria-labelledby="od-map-title">
      <div className="od-map-head">
        <h1 id="od-map-title" className="od-h1">{t({ en: "Your map", vi: "Bản đồ của bạn" })}</h1>
        <span className="od-pill" aria-label={t({ en: `${count} of 15 drawn`, vi: `Đã vẽ ${count} / 15` })}>
          {count} / {ANIMALS.length}
        </span>
      </div>
      <div className="od-map-wrap">
      <div className="od-map-frame">
        <div className="od-map-world" data-testid="od-map">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="od-map-bg" src={MAP_IMAGE} alt={t({ en: "Illustrated map of Saigon Zoo", vi: "Bản đồ minh họa Thảo Cầm Viên" })} draggable={false} />
          {ANIMALS.map((a, ai) => {
            const d = state.drawings[a.id];
            const pos = cellPosition(a);
            const drawn = Boolean(d && !isBlankDrawing(d.dataUrl));
            return (
              <div
                key={a.id}
                className={`od-cellbox${d ? " drawn" : ""}`}
                style={{ left: `${pos.x}%`, top: `${pos.y}%`, ["--rot" as string]: `${((ai * 23) % 13) - 6}deg` }}
                data-cell={a.id}
              >
                <svg className="pad" viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden>
                  <path d={enclosurePadPath(ai * 3 + 1)} className={d ? `pad-drawn${ai % 2 ? " mint" : ""}` : "pad-empty"} />
                </svg>
                {drawn ? (
                  <div className="inner">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d!.dataUrl} alt={t(a.name)} className={`od-m-${pickMotion(a.id)}`} />
                  </div>
                ) : null}
                <span className="tag">{t(a.short)}</span>
              </div>
            );
          })}
        </div>
      </div>
      </div>
      <p className="od-map-credit">{t({ en: "Paths referenced from OSM · © OpenStreetMap contributors", vi: "Lối đi tham khảo OSM · © OpenStreetMap contributors" })}</p>
      <div className="od-map-actions">
        <button type="button" className="od-round accent" onClick={onScan}>
          <span className="disc" aria-hidden>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round"><path d="M6 8.5a8 8 0 0 1 0 7M9.5 6.5a12 12 0 0 1 0 11M13 4.5a16 16 0 0 1 0 15" /></svg>
          </span>
          {t({ en: "Scan NFC", vi: "Quét NFC" })}
        </button>
        <button type="button" className="od-round" onClick={onCollection} disabled={count === 0}>
          <span className="disc" aria-hidden>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.8" strokeLinejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
          </span>
          {t({ en: "Collection", vi: "Bộ sưu tập" })}
        </button>
      </div>
    </section>
  );
}
