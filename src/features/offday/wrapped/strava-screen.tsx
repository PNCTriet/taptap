"use client";

import { useEffect, useRef, useState } from "react";
import { OdLogo, OdPill } from "@/components/offday/ink";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import { RM, easeInOut, paintRecapMap, recapStats, type ExportAssets } from "@/features/offday/wrapped/paint";
import { formatCount, type OffdayTour } from "@/features/offday/wrapped/tour";
import { paceLabel } from "@/lib/offday/track";

/** Recap screen 1: stats, summary map, Continue + Download. */
export function StravaScreen({
  tour,
  assets,
  locale,
  onReplay,
  onNext,
  onDownload,
}: {
  tour: OffdayTour;
  assets: ExportAssets | null;
  locale: WrappedLocale;
  onReplay: () => void;
  onNext: () => void;
  onDownload: () => void;
}) {
  const copy = wrappedCopy(locale);
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [u, setU] = useState(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      setU(1);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const duration = Math.max(7200, 850 * Math.max(1, tour.count));
    const tick = (now: number) => {
      const raw = Math.min(1, (now - started) / duration);
      setU(easeInOut(raw));
      if (raw < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced, tour]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !assets) return;
    const k = 3;
    if (canvas.width !== RM.w * k) {
      canvas.width = RM.w * k;
      canvas.height = RM.h * k;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, RM.w, RM.h);
    paintRecapMap(ctx, assets, u, { x: 0, y: 0, w: RM.w, h: RM.h, r: RM.r });
  }, [assets, u]);

  const stats = recapStats(tour, 1);

  return (
    <div className="od-ink od-recap" data-testid="wrapped-strava" data-portion={u.toFixed(2)}>
      <div className="od-recap-head">
        <OdLogo />
      </div>
      <div className="od-recap-stats">
        <div>
          <small>{copy.enclosures}</small>
          <b>{stats.pens}</b>
        </div>
        <div>
          <small>{copy.walked}</small>
          <b>{stats.km}</b>
        </div>
        <div>
          <small>{copy.time}</small>
          <b>{stats.time}</b>
        </div>
      </div>
      {tour.source === "gps" ? (
        <p className="od-recap-caption" data-testid="wrapped-pace">
          {locale === "vi"
            ? `Tốc độ TB ${paceLabel(tour.paceSecPerKm)} · ${formatCount(tour.steps, locale)} bước`
            : `Avg pace ${paceLabel(tour.paceSecPerKm)} · ${formatCount(tour.steps, locale)} steps`}
        </p>
      ) : null}
      <div className="od-recap-frame">
        <canvas ref={canvasRef} aria-label={copy.journeyTitle} role="img" />
      </div>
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
