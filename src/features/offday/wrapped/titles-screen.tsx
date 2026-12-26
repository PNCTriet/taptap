"use client";

import { stickerSrc } from "@/data/offday/stickers";
import { OdLogo, OdPill } from "@/components/offday/ink";
import { wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import type { OffdayTour } from "@/features/offday/wrapped/tour";

const PERSONA_ART: Record<string, string> = {
  fast: "meerkat",
  slow: "capybara",
  all: "voi",
};

/** Recap screen 3: persona title and a yellow animal illustration. */
export function TitlesScreen({
  tour,
  locale,
  onProfile,
}: {
  tour: OffdayTour;
  locale: WrappedLocale;
  name?: string;
  onName?: (name: string) => void;
  onReplay?: () => void;
  onDownload?: () => void;
  onProfile: () => void;
}) {
  const copy = wrappedCopy(locale);
  const main = tour.titles[0];
  const extras = tour.titles.slice(1);
  const art = PERSONA_ART[main?.id ?? "all"] ?? "huou";

  return (
    <div className="od-ink od-recap" data-testid="wrapped-titles">
      <div className="od-recap-head">
        <OdLogo />
      </div>
      <div className="od-persona">
        <p>{copy.youAre}</p>
        <h1>{main?.name[locale]}</h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={stickerSrc(art)} alt="" />
        <p>{main?.desc[locale]}</p>
        {extras.length ? <p>+ {extras.map((title) => title.name[locale]).join(", ")}</p> : null}
        <OdPill yellow onClick={onProfile}>
          {copy.profile}
        </OdPill>
      </div>
    </div>
  );
}
