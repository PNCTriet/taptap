"use client";

import { useEffect, useMemo, useRef } from "react";
import { MEMORIAL_ANIMAL, type OffdayAnimal } from "@/data/offday/animals";
import type { OffdayDrawing } from "@/lib/offday/state";
import type { LocalizedText } from "@/types/domain";

interface ResultScreenProps {
  animal: OffdayAnimal;
  drawing: OffdayDrawing;
  t: (text: LocalizedText) => string;
  onContinue: () => void;
  notice?: string | null;
}

/** Hand-drawn "ta-da": short black strokes radiating from the frame, plus signs and dots. */
function Rays() {
  const c = 150;
  const rays = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 + (i % 2 ? 0.08 : -0.05);
    const r1 = 128 + (i % 3) * 4;
    const r2 = r1 + (i % 2 ? 22 : 34);
    return { x1: c + Math.cos(a) * r1, y1: c + Math.sin(a) * r1, x2: c + Math.cos(a) * r2, y2: c + Math.sin(a) * r2 };
  });
  const plus: [number, number][] = [
    [62, 40], [236, 42], [30, 210], [270, 206], [150, 290],
  ];
  const dots: [number, number][] = [
    [24, 112], [278, 116], [96, 270], [222, 276], [150, 12],
  ];
  return (
    <svg className="od-rays" viewBox="0 0 300 300" aria-hidden>
      <g stroke="#111" strokeWidth={3} strokeLinecap="round" fill="#111">
        {rays.map((r, i) => (
          <line key={i} {...r} />
        ))}
        {plus.map(([x, y], i) => (
          <path key={`p${i}`} d={`M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}`} fill="none" />
        ))}
        {dots.map(([x, y], i) => (
          <circle key={`d${i}`} cx={x} cy={y} r={3.2} stroke="none" />
        ))}
      </g>
    </svg>
  );
}

function Flowers() {
  const flowers = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        left: (i * 61) % 100,
        size: 14 + ((i * 7) % 12),
        duration: 7 + ((i * 13) % 7),
        delay: -((i * 1.7) % 9),
      })),
    []
  );
  return (
    <div className="od-flowers" aria-hidden>
      {flowers.map((f, i) => (
        <svg
          key={i}
          className="od-flower"
          width={f.size}
          height={f.size}
          viewBox="-12 -12 24 24"
          style={{ left: `${f.left}%`, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s` }}
        >
          <g fill="#fff" stroke="#999" strokeWidth={0.8}>
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse key={deg} cx={0} cy={-6} rx={4} ry={6} transform={`rotate(${deg})`} />
            ))}
            <circle r={2.6} fill="#777" stroke="none" />
          </g>
        </svg>
      ))}
    </div>
  );
}

export function ResultScreen({ animal, drawing, t, onContinue, notice }: ResultScreenProps) {
  const memorial = animal.id === MEMORIAL_ANIMAL;
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => btnRef.current?.focus({ preventScroll: true }), 900);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <section className="od-screen od-result" aria-labelledby="od-result-name" style={{ position: "relative" }}>
      {memorial ? <Flowers /> : null}
      <div className="od-result-stage" style={{ position: "relative", zIndex: 1 }}>
        {memorial ? null : <Rays />}
        <div className="od-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="od-frame-img" src={drawing.dataUrl} alt={t(animal.name)} />
        </div>
      </div>
      <div className="od-spacer" />
      <div style={{ position: "relative", zIndex: 1, width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <h1 id="od-result-name" className="od-result-name">{t(animal.name)}</h1>
        <p className="od-fact">{t(animal.fact)}</p>
      </div>
      <div className="od-spacer" />
      {notice ? (
        <p className="od-note" role="status" style={{ position: "relative", zIndex: 1 }}>{notice}</p>
      ) : null}
      <button ref={btnRef} type="button" className={`od-btn block ${memorial ? "on-dark" : "accent"}`} style={{ position: "relative", zIndex: 1 }} onClick={onContinue}>
        {t({ en: "Continue", vi: "Tiếp tục" })}
      </button>
    </section>
  );
}
