"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { OdPill } from "@/components/offday/ink";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { makeReveal, REVEAL_DONE, REVEAL_H, REVEAL_S, REVEAL_W } from "@/features/offday/carousel/reveal";
import { SaveDialog } from "@/features/offday/carousel/save-dialog";
import type { WrapScene } from "@/features/offday/carousel/scene";
import { pilotLog } from "@/lib/offday/pilot-track";

const COPY = {
  vi: { wrap: "Coi wrapped", save: "Lưu clip này", skip: "Bỏ qua" },
  en: { wrap: "See the wrap", save: "Save this clip", skip: "Skip" },
} as const;

const VIEW = 0.6;

/** Plays the reveal full screen, then offers it as a clip. */
export function RevealView({ scene, locale, onDone }: { scene: WrapScene; locale: "en" | "vi"; onDone: () => void }) {
  const copy = COPY[locale];
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [told, setTold] = useState(false);
  const [saving, setSaving] = useState(false);
  const paint = useMemo(() => makeReveal(scene, locale, VIEW), [scene, locale]);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    if (!paint) onDone();
  }, [paint, onDone]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !paint || saving) return;
    if (reduced) {
      paint(ctx, REVEAL_DONE);
      setTold(true);
      return;
    }
    let raf = 0;
    const step = (now: number) => {
      startRef.current ??= now;
      const t = (now - startRef.current) / 1000;
      paint(ctx, t);
      if (t > REVEAL_DONE) setTold(true);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [paint, reduced, saving]);

  return (
    <div className="od-ink od-reveal" data-testid="od-reveal" data-told={told || undefined} data-animal={scene.words.ketqua?.animal}>
      <canvas ref={canvasRef} width={REVEAL_W * VIEW} height={REVEAL_H * VIEW} role="img" aria-label={(scene.words.ketqua?.text ?? []).join(". ")} />
      {told ? (
        <div className="od-reveal-bar">
          <OdPill onClick={onDone} data-testid="od-reveal-next">
            {copy.wrap}
          </OdPill>
          <OdPill className="is-ghost" onClick={() => setSaving(true)} data-testid="od-reveal-save">
            {copy.save}
          </OdPill>
        </div>
      ) : (
        <button type="button" className="od-skip" onClick={() => setTold(true)}>
          {copy.skip}
        </button>
      )}
      {saving ? (
        <SaveDialog
          job={{
            stem: "offday-reveal",
            story: { w: REVEAL_W, h: REVEAL_H, seconds: REVEAL_S, still: REVEAL_DONE },
            paints: [
              (() => {
                const full = makeReveal(scene, locale, 1);
                return (ctx: CanvasRenderingContext2D, t: number) => full?.(ctx, t);
              })(),
            ],
          }}
          locale={locale}
          onClose={() => setSaving(false)}
          onDone={(ok, kind) => pilotLog("wrap_download", { step: "wrap", payload: { ok, kind, reveal: true } })}
        />
      ) : null}
    </div>
  );
}
