"use client";

import { useMemo, type CSSProperties } from "react";
import { FRAMES } from "@/data/offday/nhi-art";
import { layoutOverlay, overlayColor, type OverlayKind } from "@/lib/offday/nhi-filters";

/**
 * Live preview of the sticker overlay: the same layout as the exported photo, with each sticker
 * popping in and then swaying a little.
 */
export function StickerOverlay({
  kind,
  density,
  seed,
  blocked,
}: {
  kind: OverlayKind;
  density: number;
  seed: number;
  blocked: (nx: number, ny: number) => boolean;
}) {
  const items = useMemo(() => layoutOverlay(kind, density, seed, blocked), [kind, density, seed, blocked]);
  const { w, h } = FRAMES.photo;
  return (
    <svg key={`${kind}-${seed}`} className="od-n-fill" viewBox={`0 0 ${w} ${h}`} data-testid="od-n-overlay" data-kind={kind} aria-hidden>
      {items.map((item) => (
        <g key={item.id} transform={`translate(${item.x} ${item.y}) rotate(${item.rot}) scale(${item.scale}) translate(${-item.sprite.w / 2} ${-item.sprite.h / 2})`}>
          <g
            className="od-n-bloom"
            style={{ "--d": `${(item.id % 9) * 0.07}s`, "--sway": `${2.8 + (item.id % 5) * 0.45}s`, "--amp": `${3 + (item.id % 4)}deg` } as CSSProperties}
          >
            <path className="od-n-sway" d={item.sprite.d} fill={overlayColor(kind)} />
          </g>
        </g>
      ))}
    </svg>
  );
}
