"use client";

import { POSE_VIEWBOX, posePathsFor } from "@/variants/op2/lib/offday/pose-paths";

/** Line-art pose the visitor stands inside. White halo so the ink reads on any photo. */
export function PoseOverlay({ animalId }: { animalId: string }) {
  const paths = posePathsFor(animalId);
  return (
    <svg
      className="od-pose-overlay"
      viewBox={`0 0 ${POSE_VIEWBOX.w} ${POSE_VIEWBOX.h}`}
      data-testid="od-pose-frame"
      data-animal={animalId}
      aria-hidden
    >
      <g fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
        {paths.map((d, i) => (
          <path key={`h${i}`} d={d} />
        ))}
      </g>
      <g fill="none" stroke="#1d1b20" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
        {paths.map((d, i) => (
          <path key={`i${i}`} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** Loose corner ticks for the collage viewfinder (no animal pose). */
export function ViewfinderMarks() {
  return (
    <svg className="od-viewfinder" viewBox="0 0 240 360" aria-hidden>
      <g fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round">
        <path d="M28 58 C26 40 40 26 58 24" />
        <path d="M182 24 C200 26 214 40 212 58" />
        <path d="M28 302 C26 320 40 334 58 336" />
        <path d="M212 302 C214 320 200 334 182 336" />
      </g>
      <g fill="none" stroke="#1d1b20" strokeWidth="2.4" strokeLinecap="round">
        <path d="M28 58 C26 40 40 26 58 24" />
        <path d="M182 24 C200 26 214 40 212 58" />
        <path d="M28 302 C26 320 40 334 58 336" />
        <path d="M212 302 C214 320 200 334 182 336" />
      </g>
    </svg>
  );
}
