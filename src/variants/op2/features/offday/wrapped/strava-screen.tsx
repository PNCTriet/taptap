"use client";

import { useEffect, useRef, useState } from "react";
import { V2Bg, V2IconButton, V2Pill } from "@/variants/op2/components/offday/v2";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { wrappedCopy, type WrappedLocale } from "@/variants/op2/features/offday/wrapped/copy";
import { RM, easeInOut, paintRecapMap, recapStats, type ExportAssets } from "@/variants/op2/features/offday/wrapped/paint";
import { formatCount, type OffdayTour } from "@/variants/op2/features/offday/wrapped/tour";
import { paceLabel } from "@/variants/op2/lib/offday/track";

/** Recap map: "Hành trình của bạn" (WIREFRAME v2 › 19 recap map). The map stays inside Thư's frame. */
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
    const duration = Math.max(4200, Math.min(5600, 480 * Math.max(1, tour.count)));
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

  const stats = recapStats(tour, u);
  const done = reduced || u >= 0.995;

  return (
    <div data-testid="wrapped-strava" data-portion={u.toFixed(2)} style={{ display: "contents" }}>
      <h1 className="od-v2-text" style={{ left: 21, top: 123, width: 361, fontSize: 24, lineHeight: "30px" }}>
        {copy.journeyTitle}
      </h1>
      <div className="od-v2-abs od-v2-stats">
        <V2Bg name="stats.svg" />
        {[
          [copy.walked, stats.km],
          [copy.time, stats.time],
          [copy.enclosures, stats.pens],
        ].map(([label, value], i) => (
          <div key={label} style={{ left: [2, 129, 258][i] }}>
            <small>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>
      {tour.source === "gps" ? (
        <p className="od-v2-text" data-testid="wrapped-pace" style={{ left: 21, top: 270, width: 361, fontSize: 13, lineHeight: "18px" }}>
          {`Tốc độ TB ${paceLabel(tour.paceSecPerKm)} · ${formatCount(tour.steps, locale)} bước`}
        </p>
      ) : null}
      <div className="od-v2-abs od-v2-rmframe">
        <V2Bg name="rm_frame.svg" />
        <canvas ref={canvasRef} aria-label={copy.journeyTitle} role="img" />
      </div>
      <V2IconButton x={21} y={784} icon="ic_replay.svg" label={copy.replay} onClick={onReplay} />
      <V2Pill x={117} y={778} w={168} onClick={onNext} disabled={!done}>
        {done ? copy.next : `Đang đi ${stats.pens}`}
      </V2Pill>
      <V2IconButton x={333} y={784} icon="ic_download.svg" label={copy.download} onClick={onDownload} />
    </div>
  );
}
