"use client";

import { useEffect, useRef, useState } from "react";
import { MEMORIAL_ANIMAL, type OffdayAnimal } from "@/variants/op2/data/offday/animals";
import { CONFETTI_PIECES } from "@/variants/op2/data/offday/confetti";
import { pickMotion } from "@/variants/op2/lib/offday/map";
import { isNhiFilterId } from "@/variants/op2/lib/offday/nhi-filters";
import { downloadDataUrl, shareImage } from "@/variants/op2/lib/offday/share-image";
import type { OffdayDrawing } from "@/variants/op2/lib/offday/state";
import type { LocalizedText } from "@/types/domain";
import { V2Logo, V2Pill, V2Stage } from "./v2";

interface ResultScreenProps {
  animal: OffdayAnimal;
  drawing: OffdayDrawing;
  /** "1/12" */
  count: string;
  t: (text: LocalizedText) => string;
  onContinue: () => void;
  notice?: string | null;
}

/** Centre of the v2 showcase art box (70,224 262×362). */
const ART_CX = 201;
const ART_CY = 405;
const REVEAL_MS = 450;

/**
 * Thư's 18 confetti pieces: they burst out of the drawing, overshoot a little and
 * settle on their Figma spots, then small pops keep coming every ~1.7 s.
 */
function Confetti() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = layer.current;
    if (!root || typeof root.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers: number[] = [];
    const anims: Animation[] = [];
    const pieces = Array.from(root.querySelectorAll<HTMLImageElement>("img"));
    pieces.forEach((el, i) => {
      const [x, y, w, h] = CONFETTI_PIECES[i]!.b;
      const dx = (ART_CX + ((i * 37) % 60) - 30) - (x + w / 2);
      const dy = (ART_CY + ((i * 53) % 90) - 45) - (y + h / 2);
      const spin = (i % 2 ? 1 : -1) * (120 + ((i * 37) % 120));
      const delay = (i * 23) % 140;
      anims.push(
        el.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(.2) rotate(${spin}deg)`, opacity: 0 },
            { transform: `translate(${dx * 0.9}px, ${dy * 0.9}px) scale(.45) rotate(${spin * 0.8}deg)`, opacity: 1, offset: 0.08 },
            { transform: `translate(${-dx * 0.12}px, ${-dy * 0.12}px) scale(1.12) rotate(${-spin * 0.06}deg)`, opacity: 1, offset: 0.62 },
            { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1 },
          ],
          { duration: 950, delay, fill: "backwards", easing: "cubic-bezier(.12,.8,.25,1)" }
        )
      );
      anims.push(
        el.animate(
          [
            { transform: "rotate(0deg)" },
            { transform: `translate(${((i % 3) - 1) * 2}px, ${2 + (i % 3)}px) rotate(${(i % 2 ? 1 : -1) * (4 + (i % 4))}deg)` },
          ],
          { duration: 1500 + (i % 5) * 160, delay: delay + 960, iterations: Infinity, direction: "alternate", easing: "ease-in-out", composite: "add" }
        )
      );
    });

    let n = 0;
    const pop = () => {
      n += 1;
      const ox = ART_CX + Math.cos(n * 2.1) * 70;
      const oy = ART_CY + Math.sin(n * 1.3) * 110;
      for (let j = 0; j < 9; j++) {
        const piece = CONFETTI_PIECES[(n * 5 + j * 2) % CONFETTI_PIECES.length]!;
        const [, , w, h] = piece.b;
        const img = document.createElement("img");
        img.src = piece.src;
        img.alt = "";
        Object.assign(img.style, { left: `${ox - w * 0.3}px`, top: `${oy - h * 0.3}px`, width: `${w * 0.6}px`, height: `${h * 0.6}px` });
        root.appendChild(img);
        const angle = (j / 9) * Math.PI * 2 + n * 0.7;
        const r = 55 + ((j * 29 + n * 13) % 50);
        const rot = (j % 2 ? 1 : -1) * (90 + ((j * 41) % 160));
        const a = img.animate(
          [
            { transform: "translate(0, 0) scale(.3) rotate(0deg)", opacity: 0 },
            { transform: `translate(${Math.cos(angle) * r * 0.55}px, ${Math.sin(angle) * r * 0.55}px) scale(1) rotate(${rot * 0.4}deg)`, opacity: 1, offset: 0.18 },
            { transform: `translate(${Math.cos(angle) * r}px, ${Math.sin(angle) * r + 10}px) scale(.9) rotate(${rot}deg)`, opacity: 0 },
          ],
          { duration: 900, easing: "cubic-bezier(.05,.7,.3,1)", fill: "forwards" }
        );
        a.onfinish = () => img.remove();
      }
      timers.push(window.setTimeout(pop, 1700));
    };
    timers.push(window.setTimeout(pop, 1300));
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      anims.forEach((a) => a.cancel());
    };
  }, []);

  return (
    <div ref={layer} className="od-v2-abs od-v2-confetti" aria-hidden>
      {CONFETTI_PIECES.map((piece, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={piece.src} alt="" style={{ left: piece.b[0], top: piece.b[1], width: piece.b[2], height: piece.b[3] }} />
      ))}
    </div>
  );
}

/** Showcase (WIREFRAME v2): name, count, the drawing 20% larger than v1, confetti, "Tin tức lớn" fact. */
export function ResultScreen({ animal, drawing, count, t, onContinue, notice }: ResultScreenProps) {
  const memorial = animal.id === MEMORIAL_ANIMAL;
  const btnRef = useRef<HTMLButtonElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const photo = drawing.photoDataUrl;
  const shot = drawing.filterId === "pose" || drawing.filterId === "collage" || isNhiFilterId(drawing.filterId);

  useEffect(() => {
    const reveal = window.setTimeout(() => setRevealed(true), REVEAL_MS);
    const focus = window.setTimeout(() => btnRef.current?.focus({ preventScroll: true }), 900);
    return () => {
      window.clearTimeout(reveal);
      window.clearTimeout(focus);
    };
  }, []);

  return (
    <V2Stage label={t(animal.name)} className={memorial ? "is-dark" : ""}>
      <V2Logo />
      <h1 id="od-result-name" className="od-v2-text" style={{ left: 41, top: 161, width: 320, height: 30, lineHeight: "30px", fontSize: 24 }}>
        {t(animal.name)}
      </h1>
      <span className="od-v2-text" style={{ left: 91, top: 191, width: 220, lineHeight: "20px", fontSize: 14 }}>{count}</span>
      <div className={`od-v2-abs od-v2-res-art${photo ? " has-photo" : ""}${shot ? " is-shot" : ""}${drawing.filterId === "collage" ? " is-collage" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo ?? drawing.dataUrl}
          alt={t(animal.name)}
          className={revealed && !shot ? `od-m-${pickMotion(animal.id)}` : undefined}
        />
      </div>
      {photo && shot ? (
        <div className="od-v2-shot-actions">
          <button
            type="button"
            data-testid="od-result-save"
            onClick={() => {
              downloadDataUrl(photo, `offday-${animal.id}.jpg`);
              setNote(t({ en: "Saved to this device.", vi: "Đã lưu trên máy." }));
            }}
          >
            {t({ en: "Save", vi: "Lưu" })}
          </button>
          <button
            type="button"
            data-testid="od-result-share"
            onClick={() => {
              void shareImage(photo, {
                title: t(animal.name),
                text: t(animal.name),
                filename: `offday-${animal.id}.jpg`,
              }).then((outcome) => {
                if (outcome === "cancelled") return;
                setNote(
                  outcome === "shared"
                    ? t({ en: "Share sheet opened.", vi: "Đã mở bảng chia sẻ." })
                    : t({ en: "Saved to this device.", vi: "Đã lưu trên máy." })
                );
              });
            }}
          >
            {t({ en: "Share", vi: "Chia sẻ" })}
          </button>
        </div>
      ) : null}
      {revealed && !memorial ? <Confetti /> : null}
      {revealed ? (
        <div className="od-v2-abs od-v2-fact">
          <span className="t">{t({ en: "Big news!!!", vi: "Tin tức lớn!!!" })}</span>
          {t(animal.fact)}
        </div>
      ) : null}
      {note || notice ? (
        <p className="od-v2-text" role="status" style={{ left: 31, top: 742, width: 340, fontSize: 12, lineHeight: "16px" }}>
          {note ?? notice}
        </p>
      ) : null}
      <V2Pill x={91} y={780} onClick={onContinue} buttonRef={btnRef}>
        {t({ en: "Continue", vi: "Tiếp tục" })}
      </V2Pill>
    </V2Stage>
  );
}
