"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { WRAP_INTRO, WRAP_OPENING } from "@/data/offday/wrap-lines";
import { loadInstaxFonts } from "@/lib/offday/instax";
import { INTRO_END, mountIntroWords } from "@/lib/offday/intro-motion";
import { OdLang, OdPill, type Lang } from "./ink";

const COPY = {
  vi: { skip: "Bỏ qua", la: "bạn là", thu: ["voi?", "tê giác?", "hươu cao cổ?", "ngựa vằn?", "cá sấu?", "hồng hạc?", "hươu sao?"] },
  en: { skip: "Skip", la: "are you", thu: ["an elephant?", "a rhino?", "a giraffe?", "a zebra?", "a croc?", "a flamingo?", "a deer?"] },
} as const;
/** How long a slow network may hold the first frame before the visitor gets the question and the button anyway. */
const PATIENCE_MS = 4000;

/**
 * Liquid metal turns into the zoo, then into "?", then twelve prints explain the wrap.
 * The film (12 s, no sound, no words) sits under words drawn on its clock. Its last frame is a still,
 * and that still is the whole screen when the visitor skips, prefers less motion, or the phone refuses to play.
 */
export function IntroScreen({ lang, onLang, onStart }: { lang: Lang; onLang: (lang: Lang) => void; onStart: () => void }) {
  const ask = WRAP_INTRO[lang][0]!;
  /** Two lines at most: a third would run into the "?". */
  const question = ask.cau.split("\n").length > 2 ? ask.cau.replace("\n", " ") : ask.cau;
  const open = WRAP_OPENING[lang];
  const copy = COPY[lang];
  const reduced = usePrefersReducedMotion();
  const [over, setOver] = useState(false);
  const done = over || reduced;
  const film = useRef<HTMLVideoElement>(null);
  const words = useRef<HTMLDivElement>(null);
  /** True once the film is moving: from then on the slow network timer has nothing to say. */
  const playing = useRef(false);

  useEffect(() => {
    void loadInstaxFonts();
  }, []);

  useEffect(() => {
    if (done) return;
    const video = film.current;
    if (!video) return;
    const stop = () => setOver(true);
    // Low Power Mode on iPhone refuses to autoplay: go straight to the question.
    video.play().catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) stop();
    });
    const id = window.setTimeout(() => !playing.current && stop(), PATIENCE_MS);
    return () => window.clearTimeout(id);
  }, [done]);

  useEffect(() => {
    if (!words.current) return;
    const draw = mountIntroWords(words.current, { chao: open.chao, la: copy.la, thu: [...copy.thu], hoi: question, nhip: open.nhip, phu: ask.phu });
    if (done) {
      draw(INTRO_END + 5);
      return;
    }
    let frame = requestAnimationFrame(function tick() {
      const video = film.current;
      if (video) draw(video.currentTime);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [ask, question, open, copy, done]);

  return (
    <section className={`od-ink od-intro${done ? " is-done" : ""}`} data-testid="od-intro" data-done={done || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="od-intro-end" src="/offday/intro/end.webp" alt="" />
      {done ? null : (
        <video
          ref={film}
          src="/offday/intro/intro.mp4"
          poster="/offday/intro/start.webp"
          muted
          playsInline
          autoPlay
          preload="auto"
          disablePictureInPicture
          aria-hidden
          onPlaying={() => (playing.current = true)}
          onEnded={() => setOver(true)}
          onError={() => setOver(true)}
        />
      )}
      <h1 className="sr-only">{ask.cau}</h1>
      <div ref={words} className="od-intro-words" aria-hidden />
      {done ? (
        <OdPill onClick={onStart} data-testid="od-intro-go">
          {ask.nut.charAt(0).toUpperCase() + ask.nut.slice(1)}
        </OdPill>
      ) : (
        <button type="button" className="od-skip" onClick={() => setOver(true)} data-testid="od-intro-skip">
          {copy.skip}
        </button>
      )}
      <OdLang lang={lang} onLang={onLang} />
    </section>
  );
}
