"use client";

import { useEffect, useRef, useState } from "react";
import type { OffdayAnimal } from "@/data/offday/animals";
import { FRAME_PAD, frameFor, isNhiFilterId } from "@/lib/offday/nhi-filters";
import { resultMessage } from "@/lib/offday/result-message";
import { shareImage } from "@/lib/offday/share-image";
import type { OffdayDrawing } from "@/lib/offday/state";
import type { LocalizedText } from "@/types/domain";
import { HandButton, NhiStage, at } from "./nhi-ui";

interface ResultScreenProps {
  animal: OffdayAnimal;
  drawing: OffdayDrawing;
  /** Enclosures done so far, this one included. */
  done: number;
  total: number;
  t: (text: LocalizedText) => string;
  onContinue: () => void;
  notice?: string | null;
}

/** A finished enclosure: a cheer, the picture in its own frame, "Tiếp tục". Tapping the picture saves or shares it. */
export function ResultScreen({ animal, drawing, done, total, t, onContinue, notice }: ResultScreenProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const src = drawing.photoDataUrl ?? drawing.dataUrl;
  const filter = isNhiFilterId(drawing.filterId) ? drawing.filterId : "flower";
  const frame = frameFor(filter);
  // Where each frame sits on its own artboard. The photo frame is 77 lower here than on the camera.
  const top = filter === "polaroid" || filter === "animal-frame" ? frame.y : 234.7;
  const [line1, line2] = resultMessage(done, total, animal.name.vi);

  useEffect(() => {
    const focus = window.setTimeout(() => btnRef.current?.focus({ preventScroll: true }), 700);
    return () => window.clearTimeout(focus);
  }, []);

  const save = async () => {
    const outcome = await shareImage(src, { title: t(animal.name), text: t(animal.name), filename: `offday-${animal.id}.jpg` });
    if (outcome === "downloaded") setNote("Đã tải ảnh về máy.");
  };

  return (
    <NhiStage label={t(animal.name)}>
      <h1 className="od-n-text" data-testid="od-result-message" style={at(10, filter === "polaroid" ? 152.5 : 160, 420)}>
        {line1}
        <br />
        {line2}
      </h1>
      <button
        type="button"
        className="od-n-btn od-n-reveal"
        aria-label="Lưu hoặc chia sẻ ảnh"
        data-testid="od-result-save"
        style={at(frame.x - FRAME_PAD, top - FRAME_PAD, frame.w + FRAME_PAD * 2, frame.h + FRAME_PAD * 2)}
        onClick={() => void save()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={t(animal.name)} style={{ objectFit: "contain" }} />
      </button>
      <HandButton art="btn-continue" x={136} y={filter === "polaroid" ? 811.5 : 785.9} w={168.1} h={51.8} onClick={onContinue} buttonRef={btnRef}>
        TIẾP TỤC
      </HandButton>
      {note || notice ? (
        <p className="od-n-toast" role="status">
          {note ?? notice}
        </p>
      ) : null}
    </NhiStage>
  );
}
