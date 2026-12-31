"use client";

import { useEffect, useState } from "react";
import { drawCover, loadPicture, makeCanvas } from "@/lib/offday/canvas-kit";
import { isBlankDrawing } from "@/lib/offday/drawing";
import { loadShots } from "@/lib/offday/shots-store";
import type { OffdayState } from "@/lib/offday/state";
import { isTemplate } from "@/lib/offday/templates";

/** Small copies, so a map of twelve full photos does not weigh on the phone. */
async function small(src: string): Promise<string | null> {
  const pic = await loadPicture(src);
  const made = pic && makeCanvas(210, 240);
  if (!pic || !made) return null;
  drawCover(made.ctx, pic, 0, 0, 210, 240, 0.28);
  return made.canvas.toDataURL("image/jpeg", 0.82);
}

/** The visitor's own photo of each stop, without the template around it. */
export function useStopPhotos(drawings: OffdayState["drawings"], on: boolean): Record<string, string> {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!on) return;
    let active = true;
    void Promise.all(
      Object.entries(drawings).map(async ([id, drawing]) => {
        const saved = drawing.photoDataUrl ?? (isBlankDrawing(drawing.dataUrl) ? null : drawing.dataUrl);
        const plain = isTemplate(drawing.filterId) ? (await loadShots(id))?.photos[0] : null;
        const src = plain ?? saved;
        return [id, src ? await small(src) : null] as const;
      })
    ).then((all) => {
      if (active) setPhotos(Object.fromEntries(all.filter((one): one is readonly [string, string] => Boolean(one[1]))));
    });
    return () => {
      active = false;
    };
  }, [drawings, on]);
  return photos;
}

/** A tiny instant print: the photo once there is one, an empty frame until then. Hidden spots keep a black frame. */
export function StopPhoto({ src, tilt = 0, hidden = false }: { src?: string; tilt?: number; hidden?: boolean }) {
  return (
    <span className={`od-stop-photo${src ? " has-photo" : ""}${hidden ? " is-hidden" : ""}`} style={{ rotate: `${src ? tilt : 0}deg` }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" draggable={false} />
      ) : hidden ? (
        <i>?</i>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 8h3l1.6-2.4h6.8L17 8h3c.6 0 1 .4 1 1v9c0 .6-.4 1-1 1H4c-.6 0-1-.4-1-1V9c0-.6.4-1 1-1Z" />
          <circle cx="12" cy="13" r="3.4" />
        </svg>
      )}
    </span>
  );
}
