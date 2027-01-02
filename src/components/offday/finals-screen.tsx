"use client";

import { useEffect, useState } from "react";
import { animalsMet, isOpen, nextMilestone } from "@/data/offday/milestones";
import { WRAP_FINALISTS, WRAP_MILESTONES } from "@/data/offday/wrap-lines";
import { RARE_FILM } from "@/lib/offday/film";
import { loadInstaxFonts } from "@/lib/offday/instax";
import type { OffdayState } from "@/lib/offday/state";
import { loadNotes, saveNotes, type WrapNotes } from "@/lib/offday/wrap-notes";
import { pickFinalists, resultOf, wrapFacts } from "@/lib/offday/wrap-words";
import { OdPill, type Lang } from "./ink";
import type { Walk } from "./print-result";

const COPY = {
  vi: { album: "Coi album đen", next: "Đi tiếp", togo: (n: number) => `Còn ${n} điểm`, film: (name: string) => `Camera có thêm film "${name}"` },
  en: { album: "See the black album", next: "Keep going", togo: (n: number) => `${n} stops to go`, film: (name: string) => `New film in your camera: "${name}"` },
} as const;

/** Settles the two finalists once, at the eighth stop, and keeps them. */
export function settleFinalists(state: OffdayState, walk: Walk): WrapNotes {
  const notes = loadNotes();
  if (notes.finalists.length === 2 || !isOpen("finals", animalsMet(state))) return notes;
  const next = { ...notes, finalists: pickFinalists(wrapFacts(state, notes, walk), notes) };
  saveNotes(next);
  return next;
}

/** Eighth stop: two shapes run at each other on black. One of them is the visitor. */
export function FinalsScreen({ state, walk, lang, onAlbum, onNext }: { state: OffdayState; walk: Walk; lang: Lang; onAlbum: () => void; onNext: () => void }) {
  const copy = COPY[lang];
  const text = WRAP_MILESTONES[lang].chungket[0]!;
  const [finalists] = useState(() => settleFinalists(state, walk).finalists);
  const [ready, setReady] = useState(false);
  const goal = nextMilestone(animalsMet(state));

  useEffect(() => {
    let active = true;
    void loadInstaxFonts().then(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className={`od-ink od-finals${ready ? " is-ready" : ""}`} data-testid="od-finals" data-pair={finalists.join(",")}>
      <h1>{text.to}</h1>
      <p>{text.nho}</p>
      <div className="od-finals-pair">
        {finalists.map((id) => (
          <figure key={id}>
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/offday/wrap/thu/${id}-bong.webp`} alt="" />
              <b>{resultOf(id)[lang].ten}</b>
            </div>
            <figcaption>{WRAP_FINALISTS[id]?.[lang]}</figcaption>
          </figure>
        ))}
        <i aria-hidden>?</i>
      </div>
      <p className="od-finals-togo">
        {goal ? <small>{copy.togo(goal.at - animalsMet(state))}</small> : null}
        {text.ke}
        {goal ? <small className="od-finals-film">{copy.film(RARE_FILM.name[lang])}</small> : null}
      </p>
      <div className="od-strip-bar">
        <OdPill className="is-ghost" onClick={onAlbum} data-testid="od-finals-album">
          {copy.album}
        </OdPill>
        <OdPill onClick={onNext} data-testid="od-finals-next">
          {copy.next}
        </OdPill>
      </div>
    </section>
  );
}
