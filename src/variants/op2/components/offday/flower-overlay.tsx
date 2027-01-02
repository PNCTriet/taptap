"use client";

import { useMemo } from "react";
import { isOnPerson, type PersonMaskResult } from "@/variants/op2/lib/offday/person-segment";

interface FlowerItem {
  id: number;
  x: number; // 0..100 (SVG viewBox 300x400)
  y: number;
  size: number;
  rot: number;
  withStem: boolean;
  stemCurve: number;
  stemLen: number;
  delay: number;
  swayDur: number;
  swayAmp: number;
  bloomDur: number;
}

function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/** Same 20 anchor positions as `renderNhiFilter` so live preview matches export. */
const ANCHORS: ReadonlyArray<[number, number, number, boolean]> = [
  [0.18, 0.87, 0.056, true],
  [0.34, 0.82, 0.062, true],
  [0.64, 0.84, 0.058, true],
  [0.78, 0.82, 0.06, true],
  [0.1, 0.72, 0.045, true],
  [0.88, 0.78, 0.042, true],
  [0.12, 0.22, 0.036, false],
  [0.24, 0.36, 0.062, true],
  [0.82, 0.18, 0.04, false],
  [0.86, 0.38, 0.056, false],
  [0.64, 0.14, 0.048, true],
  [0.44, 0.28, 0.036, false],
  [0.16, 0.54, 0.042, true],
  [0.82, 0.58, 0.038, false],
  [0.52, 0.72, 0.04, true],
  [0.28, 0.14, 0.032, false],
  [0.72, 0.32, 0.034, false],
  [0.9, 0.24, 0.032, false],
  [0.08, 0.4, 0.038, false],
  [0.58, 0.52, 0.034, false],
];

function buildPetalPath(size: number): string {
  const petals = 5;
  const parts: string[] = [];
  for (let i = 0; i < petals; i++) {
    const a1 = (i / petals) * Math.PI * 2 - Math.PI / 2;
    const aMid = a1 + Math.PI / petals;
    const a2 = ((i + 1) / petals) * Math.PI * 2 - Math.PI / 2;
    const rOuter = size * (0.9 + (i % 2) * 0.08);
    const rInner = size * 0.34;
    const x1 = Math.cos(a1) * rInner;
    const y1 = Math.sin(a1) * rInner;
    const cx1 = Math.cos(a1 - 0.14) * rOuter * 1.1;
    const cy1 = Math.sin(a1 - 0.14) * rOuter * 1.1;
    const mx = Math.cos(aMid) * rOuter;
    const my = Math.sin(aMid) * rOuter;
    const cx2 = Math.cos(a2 + 0.14) * rOuter * 1.1;
    const cy2 = Math.sin(a2 + 0.14) * rOuter * 1.1;
    const x2 = Math.cos(a2) * rInner;
    const y2 = Math.sin(a2) * rInner;
    if (i === 0) parts.push(`M ${x1.toFixed(2)} ${y1.toFixed(2)}`);
    parts.push(`Q ${cx1.toFixed(2)} ${cy1.toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`);
    parts.push(`Q ${cx2.toFixed(2)} ${cy2.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`);
  }
  parts.push("Z");
  return parts.join(" ");
}

/**
 * Animated hand-drawn white flower overlay for Nhi's `flower` filter.
 * Flowers bloom/pop in with a staggered spring and gently sway in the breeze.
 */
export function AnimatedFlowerOverlay({
  density,
  seed,
  personMask = null,
}: {
  density: number;
  seed: number;
  personMask?: PersonMaskResult | null;
}) {
  const flowers = useMemo<FlowerItem[]>(() => {
    const rng = makeRng(seed);
    const clamped = Math.max(0.15, Math.min(1, density));
    const count = Math.round(5 + clamped * 15);
    const w = 300;
    const h = 400;

    return ANCHORS.slice(0, count)
      .map((a, i) => {
        const nx = Math.max(0.06, Math.min(0.94, a[0] + (rng() - 0.5) * 0.06));
        const ny = Math.max(0.08, Math.min(0.92, a[1] + (rng() - 0.5) * 0.05));
        // Skip flower centers that fall straight on top of the detected person
        const size = w * a[2] * (0.85 + rng() * 0.3);
        const item: FlowerItem = {
          id: i,
          x: w * nx,
          y: h * ny,
          size,
          rot: (rng() - 0.5) * 28,
          withStem: a[3],
          stemCurve: (rng() - 0.5) * 1.1,
          stemLen: size * (2.0 + rng() * 1.8),
          delay: (i % 8) * 0.09 + rng() * 0.12,
          swayDur: 2.8 + rng() * 2.2,
          swayAmp: a[3] ? 3.5 + rng() * 4.5 : 2 + rng() * 3,
          bloomDur: 0.45 + rng() * 0.25,
        };
        return { item, nx, ny };
      })
      .filter(({ nx, ny }) => !isOnPerson(personMask, nx, ny, 0.42))
      .map(({ item }) => item);
  }, [density, seed, personMask]);

  return (
    <svg
      key={seed}
      className="od-nhi-flower-overlay"
      viewBox="0 0 300 400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      {flowers.map((f) => {
        const strokeW = Math.max(1.5, f.size * 0.095);
        const rootX = f.stemCurve * f.size * 0.45;
        const rootY = f.size * 0.38 + f.stemLen;
        const swayClass = f.withStem ? "od-fl-sway" : "od-fl-float";
        const style = {
          "--fl-delay": `${f.delay.toFixed(2)}s`,
          "--fl-sway-dur": `${f.swayDur.toFixed(2)}s`,
          "--fl-sway-amp": `${f.swayAmp.toFixed(1)}deg`,
          "--fl-bloom-dur": `${f.bloomDur.toFixed(2)}s`,
          transformOrigin: f.withStem ? `${rootX.toFixed(1)}px ${rootY.toFixed(1)}px` : "0px 0px",
        } as React.CSSProperties;

        return (
          <g key={f.id} transform={`translate(${f.x.toFixed(1)} ${f.y.toFixed(1)})`}>
            <g className={swayClass} style={style}>
              <g className="od-fl-bloom" style={style}>
                <g transform={`rotate(${f.rot.toFixed(1)})`} fill="none" stroke="#FFFFFF" strokeWidth={strokeW.toFixed(2)} strokeLinecap="round" strokeLinejoin="round">
                  {f.withStem ? (
                    <path
                      d={`M 0 ${(f.size * 0.38).toFixed(2)} Q ${(f.stemCurve * f.size).toFixed(2)} ${(f.size * 0.38 + f.stemLen * 0.5).toFixed(2)} ${rootX.toFixed(2)} ${rootY.toFixed(2)}`}
                    />
                  ) : null}
                  <path d={buildPetalPath(f.size)} />
                  <circle cx="0" cy="0" r={(f.size * 0.2).toFixed(2)} />
                </g>
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
