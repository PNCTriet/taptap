"use client";

import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { WRAP_CLUES, WRAP_INTRO, WRAP_OPENING, WRAP_REMARKS, WRAP_RESULTS } from "@/data/offday/wrap-lines";
import { loadInstaxFonts } from "@/lib/offday/instax";
import { OdLang, OdPill, type Lang } from "./ink";

/** Matches the last delay in offday-ink.css. */
const INTRO_MS = 9000;
const COPY = { vi: { skip: "Bỏ qua", stops: "12 điểm", photos: "12 tấm" }, en: { skip: "Skip", stops: "12 stops", photos: "12 photos" } } as const;

/** Around the greeting: left, top (% of the screen) and turn. */
const CROWD = [
  ["voi", 4, 4, -8], ["huou", 37, 2, 6], ["capybara", 68, 7, 10], ["hama", -4, 18, -14], ["gaumeo", 36, 17, -5], ["vooc", 72, 23, 8],
  ["ngua", 3, 59, -6], ["soc", 70, 57, 10], ["honghac", 37, 63, -8], ["tegiac", -3, 75, 8], ["meerkat", 70, 73, 5], ["casau", 34, 79, -4],
] as const;

const art = (id: string) => `/offday/wrap/thu/${id}.svg`;

/**
 * Hello, the question on a slot machine that stops at "?", then the wrap in three beats.
 * Every element rests in its last pose, so skipping only switches the animations off.
 */
export function IntroScreen({ lang, onLang, onStart }: { lang: Lang; onLang: (lang: Lang) => void; onStart: () => void }) {
  const ask = WRAP_INTRO[lang][0]!;
  const open = WRAP_OPENING[lang];
  const copy = COPY[lang];
  const reduced = usePrefersReducedMotion();
  const [ready, setReady] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const done = skipped || reduced;

  useEffect(() => {
    let active = true;
    const pictures = WRAP_RESULTS.map(({ animal }) => {
      const img = new Image();
      img.src = `/offday/wrap/thu/${animal}-bong.webp`;
      return img.decode().catch(() => undefined);
    });
    // A slow network must not hold the camera back.
    void Promise.race([Promise.all([loadInstaxFonts(), ...pictures]), new Promise((resolve) => window.setTimeout(resolve, 2500))]).then(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || done) return;
    const id = window.setTimeout(() => setSkipped(true), INTRO_MS);
    return () => window.clearTimeout(id);
  }, [ready, done]);

  const reel = [...WRAP_RESULTS, ...WRAP_RESULTS.slice(0, 5)];
  return (
    <section className={`od-ink od-intro${ready ? " is-ready" : ""}${done ? " is-done" : ""}`} data-testid="od-intro" data-done={done || undefined}>
      <div className="od-intro-hello" aria-hidden>
        <i />
        <i />
        <i />
        {CROWD.map(([id, x, y, deg], i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={id} src={art(id)} alt="" style={{ left: `${x}%`, top: `${y}%`, rotate: `${deg}deg`, animationDelay: `${0.1 + i * 0.05}s` }} />
        ))}
        <h2>{open.chao}</h2>
        <p>{open.gt}</p>
      </div>
      <div className="od-intro-night">
        <h1>{ask.cau}</h1>
        {open.nhip.map((line, i) => (
          <h2 key={line} className={`beat-${i + 1}`} aria-hidden>
            {line}
          </h2>
        ))}

        <div className="od-intro-stage">
          <svg className="od-intro-burst" viewBox="-100 -100 200 200" aria-hidden>
            {Array.from({ length: 16 }, (_, i) => (
              <line key={i} x1="0" y1={i % 2 ? -78 : -72} x2="0" y2={i % 2 ? -88 : -96} transform={`rotate(${i * 22.5 + 6})`} />
            ))}
          </svg>
          <div className="od-intro-print is-one" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div><img src={art("voi")} alt="" /></div>
            <span>1</span>
          </div>
          <div className="od-intro-print is-two" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div><img src={art("huou")} alt="" /></div>
            <span>2</span>
          </div>
          <p className="od-intro-clue" aria-hidden>{WRAP_CLUES.find((clue) => !clue.animal && !clue.needs)?.[lang]}</p>
          <div className="od-intro-slides" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div><b>offday</b><img src={art("voi")} alt="" /></div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div><img src={art("huou")} alt="" /><img src={art("hama")} alt="" /></div>
            <div><b>{copy.stops}</b><b>{copy.photos}</b></div>
            <div><b>{WRAP_REMARKS[1]![lang].to}</b></div>
          </div>
          <div className="od-intro-print is-main" aria-hidden>
            <div>
              <ol>
                {reel.map((result, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <li key={i}><img src={`/offday/wrap/thu/${result.animal}-bong.webp`} alt="" /></li>
                ))}
                <li><b>?</b></li>
              </ol>
            </div>
            <span>
              <ol>
                {reel.map((result, i) => (
                  <li key={i}>{result[lang].ten}</li>
                ))}
                <li>???</li>
              </ol>
            </span>
          </div>
        </div>

        <p className="od-intro-sub">{ask.phu}</p>
        <OdPill onClick={onStart} data-testid="od-intro-go">
          {ask.nut.charAt(0).toUpperCase() + ask.nut.slice(1)}
        </OdPill>
      </div>
      <OdLang lang={lang} onLang={onLang} />
      {ready && !done ? (
        <button type="button" className="od-skip" onClick={() => setSkipped(true)} data-testid="od-intro-skip">
          {copy.skip}
        </button>
      ) : null}
    </section>
  );
}
