"use client";

import { useEffect, useRef, useState } from "react";
import { at } from "@/components/offday/nhi-ui";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { CARD, DURATION_S, STILL_T, paintCard, type ExportAssets, type WrappedKind } from "@/features/offday/wrapped/paint";

/** Device pixels per artboard unit. */
const K = 2.5;
const PAD = 2;

/** A recap card drawn live. It plays its animation once each time it is opened. */
export function RecapCard({
  kind,
  assets,
  name,
  hideName,
  label,
}: {
  kind: WrappedKind;
  assets: ExportAssets | null;
  name: string;
  hideName: boolean;
  label: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const startRef = useRef<{ kind: WrappedKind; at: number } | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !assets) return;
    if (startRef.current?.kind !== kind) {
      startRef.current = { kind, at: performance.now() };
      setDone(false);
    }
    const started = startRef.current.at;
    let frame = 0;
    const tick = () => {
      const t = (performance.now() - started) / 1000;
      const finished = reduced || t >= DURATION_S[kind];
      ctx.setTransform(K, 0, 0, K, 0, 0);
      ctx.clearRect(0, 0, CARD.w + PAD * 2, CARD.h + PAD * 2);
      ctx.translate(PAD, PAD);
      paintCard(ctx, kind, assets, finished ? STILL_T : t, name, hideName);
      if (finished) setDone(true);
      else frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [kind, assets, name, hideName, reduced]);

  return (
    <div className="od-n-abs" style={at(CARD.x - PAD, CARD.y - PAD, CARD.w + PAD * 2, CARD.h + PAD * 2)}>
      <canvas
        ref={canvasRef}
        className="od-n-canvas"
        width={Math.round((CARD.w + PAD * 2) * K)}
        height={Math.round((CARD.h + PAD * 2) * K)}
        role="img"
        aria-label={label}
        data-testid={`wrapped-${kind}`}
        data-done={done}
      />
    </div>
  );
}
