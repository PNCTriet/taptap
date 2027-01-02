"use client";

import { useState } from "react";
import { V2IconButton } from "@/variants/op2/components/offday/v2";
import { wrappedCopy, type WrappedLocale } from "@/variants/op2/features/offday/wrapped/copy";
import type { OffdayTour } from "@/variants/op2/features/offday/wrapped/tour";
import type { OffdayState } from "@/variants/op2/lib/offday/state";

/**
 * Badge (WIREFRAME v2 › 21 recap con vật 3): "Bạn là" + editable name, the
 * grey frame kept for the visitor's own art, title and description. v2 has
 * only Phát lại (129,786) and Tải xuống (225,786) here, no Continue.
 */
export function TitlesScreen({
  tour,
  state,
  locale,
  name,
  onName,
  onReplay,
  onDownload,
}: {
  tour: OffdayTour;
  state: OffdayState;
  locale: WrappedLocale;
  name: string;
  onName: (name: string) => void;
  onReplay: () => void;
  onDownload: () => void;
}) {
  const copy = wrappedCopy(locale);
  const main = tour.titles[0];
  const extras = tour.titles.slice(1);
  const [value, setValue] = useState(name);
  const thumbs = state.order
    .map((id) => state.drawings[id]?.photoDataUrl ?? state.drawings[id]?.dataUrl)
    .filter((u): u is string => Boolean(u))
    .slice(0, 4);

  return (
    <div data-testid="wrapped-titles" style={{ display: "contents" }}>
      <p className="od-v2-text" style={{ left: 20, top: 123, width: 362, fontSize: 24, lineHeight: "30px" }}>
        {copy.youAre}
      </p>
      <label className="od-v2-abs od-v2-badge-name">
        <span className="sr-only">{copy.nameLabel}</span>
        <input
          type="text"
          maxLength={24}
          spellCheck={false}
          value={value}
          placeholder={copy.namePlaceholder}
          className={value ? "edited" : ""}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => onName(value.trim())}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </label>
      <div className="od-v2-abs od-v2-badge-frame od-v2-badge-collage" aria-hidden>
        {thumbs.length > 0 ? (
          <div className="od-badge-grid">
            {thumbs.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt="" className={`od-badge-photo p${i}`} />
            ))}
          </div>
        ) : null}
        <span className="od-badge-stamp">
          {state.order.length}/12
        </span>
      </div>
      <h1 className="od-v2-text" style={{ left: 52, top: 634, width: 298, fontSize: 24, lineHeight: "30px" }}>
        {main?.name[locale]}
      </h1>
      <p className="od-v2-text" style={{ left: 52, top: 676, width: 298, fontSize: 24, lineHeight: "30px", whiteSpace: "normal" }}>
        {main?.desc[locale]}
      </p>
      {extras.length ? (
        <p className="od-v2-text" style={{ left: 52, top: 744, width: 298, fontSize: 12, lineHeight: "16px", color: "#79747e", whiteSpace: "normal" }}>
          + {extras.map((title) => title.name[locale]).join(", ")}
        </p>
      ) : null}
      <V2IconButton x={129} y={786} icon="ic_replay.svg" label={copy.replay} onClick={onReplay} />
      <V2IconButton x={225} y={786} icon="ic_download.svg" label={copy.download} onClick={onDownload} />
    </div>
  );
}
