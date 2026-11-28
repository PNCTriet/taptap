"use client";

import { useEffect, useState } from "react";
import { getAnimal, type OffdayAnimal } from "@/data/offday/animals";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { PillButton, ScreenHeading } from "@/features/offday/wrapped/chrome";
import { wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import { hintPaths } from "@/features/offday/wrapped/hints";
import type { OffdayDrawing, OffdayState } from "@/lib/offday/state";
import { isBlankDrawing } from "@/lib/offday/drawing";

const CARD_MS = 2000;

function motionClass(id: string): string {
  const motions = ["wrapped-bob", "wrapped-sway", "wrapped-bounce"];
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash + id.charCodeAt(i) * 17) % motions.length;
  return motions[hash] ?? "wrapped-bob";
}

function GuideOutline({ animal }: { animal: OffdayAnimal }) {
  const paths = hintPaths(animal);
  if (!paths.length) return null;
  return (
    <svg viewBox="0 0 512 512" className="h-[78%] w-[78%] opacity-25" aria-hidden="true">
      {paths.map((d, index) => (
        <path
          key={index}
          d={d}
          fill="none"
          stroke="#111"
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function DrawingFace({
  animal,
  dataUrl,
  animate,
}: {
  animal: OffdayAnimal;
  dataUrl: string;
  animate: boolean;
}) {
  if (isBlankDrawing(dataUrl)) return <GuideOutline animal={animal} />;
  return (
    // Visitor ink is a data URL or same-origin image, not a remote asset.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      alt=""
      className={`h-[82%] w-[82%] object-contain ${animate ? motionClass(animal.id) : ""}`}
    />
  );
}

export function CollectionScreen({
  state,
  locale,
  onNext,
}: {
  state: OffdayState;
  locale: WrappedLocale;
  onNext: () => void;
}) {
  const copy = wrappedCopy(locale);
  const reduced = usePrefersReducedMotion();
  const drawn = state.order
    .map((id) => {
      const animal = getAnimal(id);
      const drawing = state.drawings[id];
      if (!animal || !drawing) return null;
      return { animal, drawing };
    })
    .filter((item): item is { animal: OffdayAnimal; drawing: OffdayDrawing } => item !== null);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"carousel" | "grid">(
    reduced || drawn.length === 0 ? "grid" : "carousel"
  );

  useEffect(() => {
    if (phase !== "carousel" || drawn.length === 0) return;
    const timer = window.setTimeout(() => {
      setIndex((current) => {
        if (current + 1 >= drawn.length) {
          setPhase("grid");
          return current;
        }
        return current + 1;
      });
    }, CARD_MS);
    return () => window.clearTimeout(timer);
  }, [phase, index, drawn.length]);

  const current = drawn[index];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-testid="wrapped-collection">
      <ScreenHeading title={copy.collectionTitle} subtitle={copy.collectionSub} />
      <div
        className={`grid flex-1 grid-cols-3 justify-items-center gap-x-2 gap-y-3 overflow-auto ${
          drawn.length <= 3 ? "content-center" : "content-start"
        } ${phase === "grid" ? "" : "invisible"}`}
        data-testid="wrapped-grid"
      >
        {drawn.map(({ animal, drawing }) => {
          const empty = isBlankDrawing(drawing.dataUrl);
          return (
            <figure key={animal.id} className="flex w-full flex-col items-center">
              <div
                className={`grid aspect-square w-full place-items-center overflow-hidden rounded-xl border-[1.5px] bg-white ${
                  empty ? "border-dashed" : "border-solid border-[#111]"
                }`}
              >
                <DrawingFace animal={animal} dataUrl={drawing.dataUrl} animate={false} />
              </div>
              <figcaption className="mt-1 max-w-full truncate text-center text-[11px] font-semibold text-[#333]">
                {animal.short[locale]}
              </figcaption>
            </figure>
          );
        })}
      </div>

      {phase === "carousel" && current ? (
        <div className="absolute inset-x-0 bottom-14 top-[4.5rem] flex flex-col items-center justify-center bg-white">
          <div
            className={`grid aspect-square w-[min(78%,300px)] place-items-center overflow-hidden rounded-[18px] border-2 border-[#111] bg-white shadow-[4px_4px_0_#111] ${
              isBlankDrawing(current.drawing.dataUrl) ? "border-dashed" : ""
            }`}
          >
            <DrawingFace animal={current.animal} dataUrl={current.drawing.dataUrl} animate={!reduced} />
          </div>
          <p className="mt-4 text-center font-gouache text-[28px] font-bold leading-tight">
            {current.animal.name[locale]}
          </p>
          <p className="mt-1 text-[13px] font-semibold text-[#666]">
            {isBlankDrawing(current.drawing.dataUrl)
              ? `${copy.notDrawn} · ${index + 1}/${drawn.length}`
              : `${index + 1} / ${drawn.length}`}
          </p>
          <div className="mt-4 flex max-w-[240px] flex-wrap justify-center gap-1.5" aria-hidden="true">
            {drawn.map((item, dot) => (
              <span
                key={item.animal.id}
                className={`h-2 w-2 rounded-full border-[1.5px] border-[#111] ${
                  dot <= index ? "bg-[#111]" : "bg-white"
                } ${dot === index ? "scale-125" : ""}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPhase("grid")}
            className="absolute bottom-0 right-0 inline-flex min-h-11 items-center rounded-full border-[1.5px] border-[#111] bg-white px-4 text-[13px] font-semibold"
          >
            {copy.skip}
          </button>
        </div>
      ) : null}

      <div className={`mt-2 ${phase === "grid" ? "" : "pointer-events-none opacity-0"}`}>
        <PillButton accent onClick={onNext} disabled={phase !== "grid" || drawn.length === 0}>
          {copy.claimTitle}
        </PillButton>
      </div>
    </div>
  );
}
