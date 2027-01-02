"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ANIMALS, getAnimal, type OffdayAnimal } from "@/variants/op2/data/offday/animals";
import { V2IconButton, V2Pill } from "@/variants/op2/components/offday/v2";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { wrappedCopy, type WrappedLocale } from "@/variants/op2/features/offday/wrapped/copy";
import { isBlankDrawing } from "@/variants/op2/lib/offday/drawing";
import { pickMotion } from "@/variants/op2/lib/offday/map";
import type { OffdayDrawing, OffdayState } from "@/variants/op2/lib/offday/state";

/** Each drawing: enters from the left, grows in the middle, ~2 s, leaves to the right (demo 7). */
const HOLD_MS = 2870;
const MANUAL_HOLD_MS = 3200;

type Slide = { key: number; index: number; dir: 1 | -1; phase: "enter" | "leave" };

/** Recap "Bộ sưu tập các chuồng bạn đã vẽ" (WIREFRAME v2 › 21 recap con vật): carousel, swipe or ←/→. */
export function CollectionScreen({
  state,
  locale,
  onReplay,
  onNext,
  onDownload,
}: {
  state: OffdayState;
  locale: WrappedLocale;
  onReplay: () => void;
  onNext: () => void;
  onDownload: () => void;
}) {
  const copy = wrappedCopy(locale);
  const reduced = usePrefersReducedMotion();
  const drawn = state.order
    .map((id) => {
      const animal = getAnimal(id);
      const drawing = state.drawings[id];
      if (!animal || !drawing || (!drawing.photoDataUrl && isBlankDrawing(drawing.dataUrl))) return null;
      return { animal, drawing };
    })
    .filter((item): item is { animal: OffdayAnimal; drawing: OffdayDrawing } => item !== null);
  const n = drawn.length;
  const [index, setIndex] = useState(0);
  const [slides, setSlides] = useState<Slide[]>(n ? [{ key: 0, index: 0, dir: 1, phase: "enter" }] : []);
  const [manual, setManual] = useState(false);
  const keyRef = useRef(1);
  const drag = useRef<{ x: number; id: number } | null>(null);

  const go = useCallback(
    (next: number, dir: 1 | -1, byHand: boolean) => {
      if (n < 2) return;
      const target = (next + n) % n;
      setManual(byHand);
      setIndex(target);
      setSlides((current) => [
        ...current.filter((s) => s.phase === "enter").map((s) => ({ ...s, phase: "leave" as const, dir })),
        { key: keyRef.current++, index: target, dir, phase: "enter" },
      ]);
    },
    [n]
  );

  useEffect(() => {
    if (n < 2 || reduced) return;
    const id = window.setTimeout(() => go(index + 1, 1, false), manual ? MANUAL_HOLD_MS : HOLD_MS);
    return () => window.clearTimeout(id);
  }, [index, manual, n, reduced, go]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") go(index + 1, 1, true);
      else if (event.key === "ArrowLeft") go(index - 1, -1, true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  const current = drawn[index];

  return (
    <div data-testid="wrapped-collection" style={{ display: "contents" }}>
      <h1 className="od-v2-text" style={{ left: 20, top: 123, width: 362, fontSize: 24, lineHeight: "30px" }}>
        {copy.collectionTitle1}
        <br />
        {copy.collectionTitle2}
      </h1>
      <div
        className="od-v2-abs od-v2-car"
        aria-live="polite"
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, id: event.pointerId };
        }}
        onPointerUp={(event) => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.id !== event.pointerId) return;
          const dx = event.clientX - d.x;
          if (Math.abs(dx) > 40) go(index + (dx > 0 ? 1 : -1), dx > 0 ? 1 : -1, true);
        }}
      >
        {n === 0 ? (
          <p className="od-v2-text" style={{ left: 0, top: 180, width: 402, fontSize: 16 }}>{copy.emptyDrawings}</p>
        ) : (
          slides.map((slide) => {
            const item = drawn[slide.index];
            if (!item) return null;
            return (
              <div
                key={slide.key}
                className={`item ${reduced ? "" : slide.phase}${slide.dir < 0 ? " back" : ""}`}
                onAnimationEnd={() => {
                  if (slide.phase === "leave") setSlides((all) => all.filter((s) => s.key !== slide.key));
                }}
                aria-hidden={slide.phase === "leave"}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.drawing.photoDataUrl ?? item.drawing.dataUrl}
                  alt={item.animal.name[locale]}
                  className={slide.phase === "enter" ? `od-m-${pickMotion(item.animal.id)}` : undefined}
                  style={item.drawing.photoDataUrl ? { borderRadius: 16, boxShadow: "0 8px 24px rgba(0,0,0,0.14)" } : undefined}
                />
              </div>
            );
          })
        )}
      </div>
      {n > 1 ? (
        <>
          <button type="button" className="od-v2-arrow" style={{ left: 8, top: 381 }} aria-label={copy.previous} onClick={() => go(index - 1, -1, true)}>
            ‹
          </button>
          <button type="button" className="od-v2-arrow" style={{ left: 358, top: 381 }} aria-label={copy.following} onClick={() => go(index + 1, 1, true)}>
            ›
          </button>
        </>
      ) : null}
      <div className="od-v2-abs od-v2-dots" aria-hidden>
        {drawn.map((item, i) => (
          <i key={item.animal.id} className={i === index ? "on" : ""} />
        ))}
      </div>
      {current ? (
        <>
          <p className="od-v2-text" style={{ left: 40, top: 652, width: 322, height: 30, lineHeight: "30px", fontSize: 20 }}>
            {current.animal.name[locale]}
          </p>
          <p className="od-v2-text" style={{ left: 90, top: 682, width: 222, lineHeight: "20px", fontSize: 14 }}>
            {index + 1}/{ANIMALS.length}
          </p>
        </>
      ) : null}
      <V2IconButton x={21} y={784} icon="ic_replay.svg" label={copy.replay} onClick={onReplay} />
      <V2Pill x={117} y={778} w={168} onClick={onNext}>
        {copy.next}
      </V2Pill>
      <V2IconButton x={333} y={784} icon="ic_download.svg" label={copy.download} onClick={onDownload} />
    </div>
  );
}
