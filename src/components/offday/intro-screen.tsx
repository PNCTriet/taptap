"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { WRAP_INTRO } from "@/data/offday/wrap-lines";
import { loadInstaxFonts } from "@/lib/offday/instax";
import { INTRO_END, INTRO_SCENES, mountIntroWords } from "@/lib/offday/intro-motion";
import { OdLang, OdPill, type Lang } from "./ink";

const COPY = {
  vi: {
    skip: "Bỏ qua",
    chao: "chào bạn,\nđây là",
    di: "đi một vòng sở thú,\nchụp hình từng con",
    mot: "trong đó có một con\ngiống bạn y chang",
    la: "bạn là",
    thu: ["hươu cao cổ?", "capybara?", "hồng hạc?"],
    nhip: ["chạm một trạm,\nchụp một tấm", "mỗi tấm hé\nmột manh mối", "trạm cuối mở wrapped:\nlộ ra bạn hệ gì"],
  },
  en: {
    skip: "Skip",
    chao: "hi there,\nthis is",
    di: "walk around the zoo,\nsnap every animal",
    mot: "one of them\nis just like you",
    la: "are you",
    thu: ["a giraffe?", "a capybara?", "a flamingo?"],
    nhip: ["tap a stop,\ntake a photo", "every photo\ndrops a clue", "last stop, wrapped:\nmeet your animal"],
  },
};
/** How long a slow network may hold the first frame before the visitor gets the question and the button anyway. */
const PATIENCE_MS = 4000;

/**
 * Ink turns into the logo, then into Nhi's animals, and tells the visitor what Off Day is before asking which animal they are.
 * The film (no sound, no words) sits under words drawn on its clock. A tap jumps to the next scene. Its last frame is a still,
 * and that still is the whole screen when the visitor skips, prefers less motion, or the phone refuses to play.
 */
export function IntroScreen({ lang, onLang, onStart }: { lang: Lang; onLang: (lang: Lang) => void; onStart: () => void }) {
  const ask = WRAP_INTRO[lang][0]!;
  /** Two lines at most: a third would run into the "?". */
  const question = ask.cau.split("\n").length > 2 ? ask.cau.replace("\n", " ") : ask.cau;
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
    const draw = mountIntroWords(words.current, { ...copy, hoi: question, ket: ask.cau });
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
  }, [ask, question, copy, done]);

  const next = (event: MouseEvent) => {
    const video = film.current;
    if (!video || done || (event.target as Element).closest("button")) return;
    const scene = INTRO_SCENES.find((at) => at > video.currentTime + 0.1);
    if (scene === undefined) setOver(true);
    else video.currentTime = scene;
  };

  return (
    <section onClick={next} className={`od-ink od-intro${done ? " is-done" : ""}`} data-testid="od-intro" data-done={done || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="od-intro-end" src="/offday/intro/end.svg" alt="" />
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
