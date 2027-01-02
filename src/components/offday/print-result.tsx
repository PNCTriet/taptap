"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { getAnimal, type OffdaySpot } from "@/data/offday/animals";
import { SLIDE_H, SLIDE_W } from "@/features/offday/carousel/plan";
import { SaveDialog, type SaveJob } from "@/features/offday/carousel/save-dialog";
import { loadPicture, type Picture } from "@/lib/offday/canvas-kit";
import { PEN, PrintShop, caption, cardBox, landed, loadInstaxFonts, undeveloped, write, fitWriting, type Span } from "@/lib/offday/instax";
import { liveFrame, loadLivePhoto, type LivePhoto } from "@/lib/offday/live-photo";
import { loadShots } from "@/lib/offday/shots-store";
import type { OffdayState } from "@/lib/offday/state";
import { loadNotes, saveNotes, withOwn, type WrapNotes } from "@/lib/offday/wrap-notes";
import { captionSpot, chooseWords, nextLine, wrapFacts } from "@/lib/offday/wrap-words";
import { OwnWords } from "./own-words";
import { OdLogo, OdPill, type Lang } from "./ink";

const COPY = {
  vi: {
    line: "Random câu",
    edit: "Sửa chữ",
    done: "Xong",
    save: "Lưu ảnh",
    flip: "Lật thẻ",
    front: "Lật lại",
    retake: "Chụp lại",
    next: "Tiếp tục",
    shot: "Ảnh vừa chụp",
  },
  en: {
    line: "Random line",
    edit: "Edit words",
    done: "Done",
    save: "Save",
    flip: "Flip",
    front: "Flip back",
    retake: "Retake",
    next: "Continue",
    shot: "The photo you just took",
  },
} as const;

/** The print on screen: paper 500 wide inside a 560 wide canvas, so the shadow and the tilt have room. */
const W = 500;
const BOX = cardBox("tall", W);
const VIEW_W = 560;
const VIEW_H = Math.round(BOX.h + 60);
const DROP: Span = [0, 0.55];
const DEVELOP: Span = [0.7, 2.8];
const INK: Span = [2.6, 3.4];

/** The lines under the photos so far, and the facts they came from. */
export type Walk = { km: number | null; startedAt: number | null };
export function captionsOf(state: OffdayState, notes: WrapNotes, walk: Walk, locale: Lang) {
  const facts = wrapFacts(state, notes, walk);
  return { facts, words: chooseWords(state.order.map(captionSpot), facts, notes, locale) };
}

/** After an instant print: the photo comes out, develops, and gets its handwritten line. Nothing to answer. */
export function PrintResult({
  spot,
  state,
  walk,
  heading,
  lang,
  notice,
  onContinue,
  onRetake,
}: {
  spot: OffdaySpot;
  state: OffdayState;
  walk: Walk;
  heading: string;
  lang: Lang;
  notice?: string | null;
  onContinue: () => void;
  onRetake: () => void;
}) {
  const copy = COPY[lang];
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState<LivePhoto | null>(null);
  const [logo, setLogo] = useState<Picture | null>(null);
  const [notes, setNotes] = useState<WrapNotes>(loadNotes);
  const [editing, setEditing] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [job, setJob] = useState<SaveJob | null>(null);
  const drawing = state.drawings[spot.id]!;
  const key = `c:${spot.id}`;
  const { facts, words } = useMemo(() => captionsOf(state, notes, walk, lang), [state, notes, walk, lang]);
  const word = words[key];
  const text = word?.text[0] ?? "";
  const textRef = useRef(text);
  // While the words are being edited they are on the text box, not on the drawing.
  textRef.current = editing ? "" : text;

  const change = (next: WrapNotes) => {
    setNotes(next);
    saveNotes(next);
  };

  // The line stays with its photo while the rest of the walk changes the facts.
  useEffect(() => {
    if (word?.id && notes.picks[key] !== word.id) change({ ...notes, picks: { ...notes.picks, [key]: word.id } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word?.id]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const shots = (await loadShots(spot.id)) ?? { photos: [drawing.photoDataUrl ?? drawing.dataUrl], burst: [] };
      const [loaded, mark] = await Promise.all([loadLivePhoto(shots), loadPicture("/offday/wrap/logo.png"), loadInstaxFonts()]);
      if (!active) return;
      setLogo(mark);
      setLive(loaded);
    })();
    return () => {
      active = false;
    };
  }, [spot.id, drawing]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !live || job) return;
    const scale = ctx.canvas.width / VIEW_W;
    const shop = new PrintShop(scale);
    const started = performance.now();
    let raf = 0;
    let last = 0;
    const paint = (now: number) => {
      if (!reduced) raf = requestAnimationFrame(paint);
      if (now - last < 1000 / 31) return;
      last = now;
      const t = reduced ? 60 : (now - started) / 1000;
      const k = Math.min(1, t / DROP[1]);
      const ease = 1 - (1 - k) ** 3;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      const grey = t < DEVELOP[0] ? 1 : undeveloped(Math.max(0.5, t), DEVELOP);
      const pic = t > INK[1] + 0.6 ? liveFrame(live, t - INK[1] - 0.6) : live.photos[0] ?? null;
      shop.print(ctx, { pic }, { kind: "tall", cx: VIEW_W / 2, cy: VIEW_H / 2 - (1 - ease) * VIEW_H, w: W, deg: -1.5 }, { grey }, () =>
        // Before its turn the line is not there yet; afterwards it only wobbles.
        t < INK[0] ? undefined : caption(ctx, "tall", W, textRef.current, reduced ? 0 : Math.max(0.75, t), INK)
      );
    };
    if (reduced) paint(1000);
    else raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [live, reduced, job, reduced ? textRef.current : ""]); // eslint-disable-line react-hooks/exhaustive-deps

  const swap = () => {
    const next = nextLine(captionSpot(spot.id, state.order.indexOf(spot.id)), words, facts, notes);
    if (next) change(next);
  };

  /** The print alone on white, as a clip or a photo for a story or a post. */
  const save = () => {
    if (!live) return;
    const shop = new PrintShop(1);
    const day = new Date(drawing.createdAt);
    const foot = `${lang === "vi" ? "Thảo Cầm Viên" : "Saigon Zoo"}, ${[day.getDate(), day.getMonth() + 1, day.getFullYear() % 100].map((n) => String(n).padStart(2, "0")).join(".")}`;
    setJob({
      stem: `offday-${spot.id}`,
      paints: [
        (ctx, seconds) => {
          const t = seconds % 6;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
          shop.print(ctx, { pic: liveFrame(live, t) }, { kind: "tall", cx: 540, cy: 590, w: 690, deg: -1.5 }, { ...landed(t, [0.8, 1]), grey: undeveloped(t, [1, 2.6]) }, () =>
            caption(ctx, "tall", 690, text, t, [2.4, 3.2])
          );
          if (logo) ctx.drawImage(logo.el, 62, 1190, 250, (250 * logo.h) / logo.w);
          const writing = { size: 46, font: PEN, max: 560, rows: 1 };
          ctx.save();
          ctx.translate(345, 1212);
          write(ctx, fitWriting(ctx, foot, writing), writing);
          ctx.restore();
        },
      ],
    });
  };

  return (
    <section className="od-ink od-result od-print" aria-label={spot.name[lang]} data-testid="od-print-result">
      <OdLogo />
      <h1>{heading}</h1>
      <div className={`od-print-card${flipped ? " is-flipped" : ""}`} style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }}>
        <div className="front" aria-hidden={flipped}>
          <canvas ref={canvasRef} width={VIEW_W * 1.5} height={VIEW_H * 1.5} role="img" aria-label={copy.shot} data-testid="od-photo-result" />
{editing ? (
            <OwnWords text={text} lang={lang} onType={(typed) => change(withOwn(notes, key, typed))} />
          ) : (
            <button type="button" tabIndex={flipped ? -1 : 0} aria-label={`${copy.edit}: ${text.replace(/\n/g, " ")}`} onClick={() => setEditing(true)} data-testid="od-print-line" />
          )}
        </div>
        <div className="back" aria-hidden={!flipped}>
          {getAnimal(spot.id) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/offday/wrap/thu/${spot.id}.svg`} alt="" />
          ) : null}
          <p>{spot.fact[lang]}</p>
        </div>
      </div>
      {notice ? <p role="status">{notice}</p> : null}
      {editing ? (
        <div className="od-print-own">
          <OdPill className="is-ink" onClick={() => setEditing(false)} data-testid="od-print-done">
            {copy.done}
          </OdPill>
        </div>
      ) : (
        <>
          <div className="od-wrap-tools">
            <button type="button" onClick={swap} disabled={flipped} data-testid="od-print-swap">
              {copy.line}
            </button>
            <button type="button" onClick={() => setEditing(true)} disabled={flipped} data-testid="od-print-edit">
              {copy.edit}
            </button>
            <button type="button" onClick={() => setFlipped((on) => !on)} data-testid="od-print-flip">
              {flipped ? copy.front : copy.flip}
            </button>
            <button type="button" onClick={save} disabled={!live} data-testid="od-print-save">
              {copy.save}
            </button>
          </div>
          <div className="od-result-actions">
            <OdPill onClick={onRetake}>{copy.retake}</OdPill>
            <OdPill className="is-ink" onClick={onContinue} data-testid="od-print-next">
              {copy.next}
            </OdPill>
          </div>
        </>
      )}
      {job ? <SaveDialog job={job} locale={lang} onClose={() => setJob(null)} /> : null}
    </section>
  );
}
