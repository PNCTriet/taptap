"use client";

import { useEffect, useRef, useState } from "react";
import { PillButton, ScreenHeading, StatPill } from "@/features/offday/wrapped/chrome";
import { wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import { MAP_SRC } from "@/features/offday/wrapped/paint";
import { formatCount, formatKm, type OffdayTour } from "@/features/offday/wrapped/tour";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";

const DURATION_MS = 8000;

function clockLabel(portion: number): string {
  const minutes = Math.floor(Math.max(0, Math.min(1, portion)) * 48);
  const hour = 9 + Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function pointAlong(
  points: Array<{ x: number; y: number }>,
  portion: number
): { x: number; y: number; drawn: Array<{ x: number; y: number }> } {
  if (!points.length) return { x: 0, y: 0, drawn: [] };
  if (points.length === 1) return { x: points[0]!.x, y: points[0]!.y, drawn: points };
  let total = 0;
  const lengths: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(length);
    total += length;
  }
  const need = portion * total;
  const drawn: Array<{ x: number; y: number }> = [points[0]!];
  let walked = 0;
  for (let i = 0; i < lengths.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const length = lengths[i] ?? 0;
    if (walked + length <= need) {
      drawn.push(b);
      walked += length;
    } else {
      const t = length ? (need - walked) / length : 0;
      const head = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      drawn.push(head);
      return { ...head, drawn };
    }
  }
  const last = points[points.length - 1]!;
  return { x: last.x, y: last.y, drawn };
}

export function StravaScreen({
  tour,
  locale,
  onNext,
}: {
  tour: OffdayTour;
  locale: WrappedLocale;
  onNext: () => void;
}) {
  const copy = wrappedCopy(locale);
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [portion, setPortion] = useState(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      setPortion(1);
      return;
    }
    let frame = 0;
    const started = performance.now();
    setPortion(0);
    const tick = (now: number) => {
      const next = Math.min(1, (now - started) / DURATION_MS);
      setPortion(next);
      if (next < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced, run, tour.route]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (width < 2 || height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const pixels = tour.route.map((point) => ({
      x: (point.x / 100) * width,
      y: (point.y / 100) * height,
    }));
    if (pixels.length < 2) return;
    const head = pointAlong(pixels, portion);
    ctx.beginPath();
    ctx.strokeStyle = "#ff6a00";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    head.drawn.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = "rgba(26,115,232,0.22)";
    ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = "#1A73E8";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.arc(head.x, head.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [portion, tour.route]);

  const km = formatKm(tour.distanceMeters * portion, locale);
  const steps = formatCount(Math.round(tour.steps * portion), locale);

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="wrapped-strava" data-portion={portion.toFixed(2)}>
      <ScreenHeading title={copy.distanceTitle} subtitle={copy.distanceSub} />
      <div className="mb-2.5 grid grid-cols-3 gap-2">
        <StatPill value={km} label={copy.distance} />
        <StatPill value={steps} label={copy.steps} />
        <StatPill value={String(tour.count)} label={copy.enclosures} />
      </div>
      <div
        ref={stageRef}
        className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border-[1.5px] border-[#111] bg-white"
      >
        {/* The illustrated zoo map. The orange line is the walked route. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={MAP_SRC} alt="" className="absolute inset-0 h-full w-full object-fill" />
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between rounded-xl border-[1.5px] border-[#111] bg-white/95 px-2.5 py-2 text-[13px] font-bold tabular-nums">
          <span>{clockLabel(portion)}</span>
          <span>{km}</span>
          <span>
            {steps} {copy.stepsUnit}
          </span>
        </div>
      </div>
      <div className="mt-2 flex flex-col gap-2">
        <PillButton onClick={() => setRun((value) => value + 1)}>{copy.replay}</PillButton>
        <PillButton accent onClick={onNext}>
          {copy.seeDrawings}
        </PillButton>
      </div>
    </div>
  );
}
