"use client";

import { BRUSH_WIDTH, inkViewBox, strokeToPath, type Stroke } from "@/features/offday/drawing";

interface DrawingSvgProps {
  strokes: Stroke[];
  color?: string;
  className?: string;
  label?: string;
  /** Extra scale for the line weight inside small thumbnails. */
  weight?: number;
}

/** Renders a visitor drawing cropped to its ink, so it fills any frame. */
export function DrawingSvg({ strokes, color = "#111111", className, label, weight = 1 }: DrawingSvgProps) {
  const viewBox = inkViewBox(strokes);
  const size = Number(viewBox.split(" ")[2]) || 1;
  // Keep the line weight readable when the ink is small (zoomed in) or large.
  const width = Math.max(BRUSH_WIDTH, size * 0.03) * weight;
  return (
    <svg viewBox={viewBox} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <g fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
        {strokes.map((s, i) => (
          <path key={i} d={strokeToPath(s)} />
        ))}
      </g>
    </svg>
  );
}
