"use client";

import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { PillButton } from "@/features/offday/wrapped/chrome";
import { titleLines, wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import type { OffdayTour } from "@/features/offday/wrapped/tour";

function Laurel() {
  const leaf = (x: number, y: number, rotate: number, fill: string) => (
    <ellipse
      key={`${x}-${y}`}
      cx={x}
      cy={y}
      rx="7"
      ry="13"
      transform={`rotate(${rotate} ${x} ${y})`}
      fill={fill}
    />
  );
  return (
    <svg viewBox="0 0 200 220" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <path d="M58 36 Q28 110 56 186" fill="none" stroke="#222" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M142 36 Q172 110 144 186" fill="none" stroke="#222" strokeWidth="3.2" strokeLinecap="round" />
      {leaf(34, 70, -70, "#3a3a3a")}
      {leaf(24, 98, -50, "#5c5c5c")}
      {leaf(22, 128, -32, "#2c2c2c")}
      {leaf(28, 156, -16, "#4a4a4a")}
      {leaf(40, 178, -4, "#6a6a6a")}
      {leaf(166, 70, 70, "#3a3a3a")}
      {leaf(176, 98, 50, "#5c5c5c")}
      {leaf(178, 128, 32, "#2c2c2c")}
      {leaf(172, 156, 16, "#4a4a4a")}
      {leaf(160, 178, 4, "#6a6a6a")}
    </svg>
  );
}

export function TitlesScreen({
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
  const main = tour.titles[0];
  const extras = tour.titles.slice(1);
  const lines = main ? titleLines(main, locale) : "";
  const long = (main?.name[locale].length ?? 0) >= 18;

  useEffect(() => {
    if (reduced) return;
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const greys = ["#222", "#444", "#666", "#888", "#111"];
    type Bit = { x: number; y: number; vx: number; vy: number; life: number; decay: number; r: number; color: string };
    const bursts: Bit[][] = [];
    const spawn = (cx: number, cy: number) => {
      const bits: Bit[] = [];
      const count = 12 + Math.floor(Math.random() * 8);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.4 + Math.random() * 3.4;
        bits.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.9 - 0.3,
          life: 1,
          decay: 0.012 + Math.random() * 0.01,
          r: 1.5 + Math.random() * 1.8,
          color: greys[i % greys.length] ?? "#444",
        });
      }
      bursts.push(bits);
    };
    const cx = width / 2;
    const cy = height * 0.42;
    for (let i = 0; i < 5; i++) {
      const angle = (Math.PI * 2 * i) / 5;
      spawn(cx + Math.cos(angle) * 120, cy + Math.sin(angle) * 90);
    }
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      if (now - last > 420 && bursts.length < 8) {
        const angle = Math.random() * Math.PI * 2;
        spawn(cx + Math.cos(angle) * 130, cy + Math.sin(angle) * 100);
        last = now;
      }
      for (const burst of bursts) {
        for (const bit of burst) {
          bit.x += bit.vx;
          bit.y += bit.vy;
          bit.vy += 0.03;
          bit.life -= bit.decay;
          if (bit.life <= 0) continue;
          ctx.globalAlpha = Math.max(0, bit.life);
          ctx.fillStyle = bit.color;
          ctx.beginPath();
          ctx.arc(bit.x, bit.y, bit.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-testid="wrapped-titles">
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />
      <div className="relative z-[1] flex flex-1 flex-col items-center justify-center px-2">
        <div className="relative grid h-[300px] w-[300px] place-items-center">
          <Laurel />
          <h1
            className="relative z-[1] whitespace-pre-line text-center font-gouache font-bold leading-[1.12]"
            style={{ fontSize: long ? 26 : 34, maxWidth: long ? 120 : 150 }}
          >
            {lines}
          </h1>
        </div>
        <p className="mt-2 max-w-[300px] text-center text-[15px] leading-snug text-[#555]">
          {main?.desc[locale]}
        </p>
        {extras.length ? (
          <p className="mt-4 max-w-[300px] rounded-xl border-[1.5px] border-[#111] bg-[#fffbe0] px-3 py-2 text-center text-[13px] leading-snug">
            {copy.alsoEarned}: {extras.map((title) => title.name[locale]).join(", ")}
          </p>
        ) : null}
      </div>
      <PillButton accent onClick={onNext}>
        {copy.saveMedia}
      </PillButton>
    </div>
  );
}
