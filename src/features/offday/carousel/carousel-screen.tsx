"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { OdLogo, OdPill } from "@/components/offday/ink";
import { OwnWords } from "@/components/offday/own-words";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { layoutWrap, tapsOf } from "@/features/offday/carousel/layout";
import { paintSlide, slideLayers, type SlideLayers } from "@/features/offday/carousel/paint";
import { ERASED_S, SLIDE_H, SLIDE_W } from "@/features/offday/carousel/plan";
import { RevealView } from "@/features/offday/carousel/reveal-view";
import { SaveDialog, type SaveJob } from "@/features/offday/carousel/save-dialog";
import { arrange, loadWrapPhotos, type WrapPhotos, type WrapScene } from "@/features/offday/carousel/scene";
import type { OffdayTour } from "@/features/offday/wrapped/tour";
import type { OffdayState } from "@/lib/offday/state";
import { pilotLog } from "@/lib/offday/pilot-track";
import { loadNotes, saveNotes, withOwn, type WrapNotes } from "@/lib/offday/wrap-notes";
import { nextLine, wrapSpots } from "@/lib/offday/wrap-words";

const COPY = {
  vi: {
    head: "Wrap của bạn xong rồi nè,\nvuốt qua coi thử!",
    making: "Đang ghép wrap từ ảnh của bạn…",
    strip: "Wrap của bạn, vuốt ngang để xem",
    prev: "Slide trước",
    next: "Slide sau",
    save: "Lưu đăng IG",
    more: "Tiếp tục",
    map: "Về bản đồ",
    swap: "Đổi ảnh bìa",
    lines: "Random câu",
    done: "Xong",
    edit: "Đổi câu",
    keep: "Ảnh chỉ nằm trên máy này. Nhớ lưu trước khi về nha.",
    hint: "Chạm vào chữ dưới ảnh để sửa, chạm câu khác để random.",
    album: "Album của bạn nè,\nvuốt qua coi thử!",
    again: "Xem lại lúc lật",
    walk: "Đi tiếp",
  },
  en: {
    head: "Your wrap is ready,\nswipe through it!",
    making: "Putting your photos together…",
    strip: "Your wrap, swipe sideways",
    prev: "Previous slide",
    next: "Next slide",
    save: "Save for IG",
    more: "Continue",
    map: "Back to the map",
    swap: "Change cover photo",
    lines: "Random lines",
    done: "Done",
    edit: "Change",
    keep: "Your photos are only on this phone. Save before you go.",
    hint: "Tap the words under a photo to edit, any other line for a random one.",
    album: "Here is your album,\nswipe through it!",
    again: "Watch the reveal",
    walk: "Keep going",
  },
} as const;

/** Slides are drawn at this share of 1080x1350 on screen; files are always full size. */
const VIEW = 0.7;

/** The wrap: a swipeable strip built from the visitor's own photos. */
export function CarouselScreen({
  state,
  tour,
  locale,
  album = false,
  reveal = false,
  onMap,
  onNext,
}: {
  state: OffdayState;
  tour: OffdayTour;
  locale: "en" | "vi";
  /** Open before the end of the walk: photos only, the result stays secret. */
  album?: boolean;
  /** Plays the moment the visitor finds out which animal they are, before the wrap. */
  reveal?: boolean;
  onMap: () => void;
  onNext: () => void;
}) {
  const copy = COPY[locale];
  const reduced = usePrefersReducedMotion();
  const [photos, setPhotos] = useState<WrapPhotos | null>(null);
  const [notes, setNotes] = useState<WrapNotes | null>(null);
  /** The stop whose photo is getting other words. Everything else in the wrap only swaps to another line. */
  const [editing, setEditing] = useState<string | null>(null);
  /** A new random line starts the text box over. */
  const [rolls, setRolls] = useState(0);
  const [at, setAt] = useState(0);
  const [revealing, setRevealing] = useState(reveal);
  const [job, setJob] = useState<SaveJob | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);

  const scene = useMemo<WrapScene | null>(() => (photos && notes ? arrange(photos, notes, locale, album) : null), [photos, notes, locale, album]);
  const layout = useMemo(() => (scene ? layoutWrap(scene, locale) : []), [scene, locale]);

  useEffect(() => {
    let active = true;
    void loadWrapPhotos(state, tour).then((next) => {
      if (!active) return;
      setNotes(loadNotes());
      setPhotos(next);
    });
    return () => {
      active = false;
    };
  }, [state, tour]);

  // The album keeps its title, so the wrap at the end can open with another one.
  const title = album ? scene?.words.album?.id : null;
  useEffect(() => {
    if (!title || !notes || notes.picks.album === title) return;
    const next = { ...notes, picks: { ...notes.picks, album: title } };
    setNotes(next);
    saveNotes(next);
  }, [title, notes]);

  const change = (next: WrapNotes) => {
    setNotes(next);
    saveNotes(next);
  };

  const swapCover = () => {
    if (!scene || !notes) return;
    change({ ...notes, cover: scene.order[(scene.order.indexOf(scene.coverId ?? "") + 1) % scene.order.length]! });
  };

  /** Another true line for each of these spots. */
  const swapLines = (keys: string[]) => {
    if (!photos || !notes || !scene) return;
    let next = notes;
    for (const spot of wrapSpots(scene.order, scene.plan.mids.length, album)) {
      if (keys.includes(spot.key)) next = nextLine(spot, arrange(photos, next, locale, album).words, photos.facts(next), next) ?? next;
    }
    change(next);
  };

  // Only the slides in view are painted. The loop pauses while files are being made.
  useEffect(() => {
    if (!scene || job || editing || revealing) return;
    const layers: SlideLayers[] = [];
    let raf = 0;
    let last = 0;
    // Each slide starts empty when it comes into view, so swiping always shows it being made.
    const cameIn: (number | null)[] = [];
    const paint = (now: number) => {
      if (!reduced) raf = requestAnimationFrame(paint);
      if (now - last < 1000 / 31) return;
      last = now;
      const strip = stripRef.current;
      if (!strip) return;
      const place = strip.scrollLeft / Math.max(1, strip.clientWidth);
      for (let i = 0; i < scene.plan.slides; i++) {
        if (!reduced && Math.abs(i - place) >= 1) {
          cameIn[i] = null;
          continue;
        }
        const ctx = canvasRefs.current[i]?.getContext("2d");
        if (!ctx) continue;
        layers[i] ??= slideLayers(scene, i, VIEW, locale);
        const since = (cameIn[i] ??= now);
        paintSlide(ctx, scene, layers[i]!, reduced ? 0 : ERASED_S + (now - since) / 1000, VIEW);
      }
    };
    if (reduced) paint(1000);
    else raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [scene, reduced, locale, job, editing, revealing]);

  const slides = useMemo(() => (scene ? Array.from({ length: scene.plan.slides }, (_, i) => i) : []), [scene]);

  const go = (step: number) => {
    const strip = stripRef.current;
    if (!strip) return;
    const to = Math.max(0, Math.min(slides.length - 1, at + step));
    strip.scrollTo({ left: to * strip.clientWidth, behavior: reduced ? "auto" : "smooth" });
  };

  const save = () => {
    if (!scene) return;
    setJob({
      stem: album ? "offday-album" : "offday-wrap",
      paints: slides.map((i) => {
        let layers: SlideLayers | null = null;
        return (ctx: CanvasRenderingContext2D, t: number) => {
          layers ??= slideLayers(scene, i, 1, locale);
          paintSlide(ctx, scene, layers, t, 1);
        };
      }),
    });
  };

  if (revealing && scene) return <RevealView scene={scene} locale={locale} onDone={() => setRevealing(false)} />;
  return (
    <div className="od-ink od-recap od-wrap" data-testid="wrapped-carousel" data-album={album || undefined} data-cover={scene?.coverId ?? undefined}>
      <div className="od-recap-head">
        <OdLogo />
      </div>
      <h1 className="od-wrap-head">{scene ? (album ? copy.album : copy.head) : copy.making}</h1>
      <div
        ref={stripRef}
        className="od-wrap-strip"
        tabIndex={0}
        role="region"
        aria-label={copy.strip}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
      >
        {slides.map((i) => (
          <div key={i} className="od-wrap-slide">
            <canvas
              ref={(el) => {
                canvasRefs.current[i] = el;
              }}
              width={SLIDE_W * VIEW}
              height={SLIDE_H * VIEW}
              data-testid={`wrap-slide-${i + 1}`}
            />
            {tapsOf(layout[i]!).map((tap) => (
              <button
                key={`${tap.key}-${tap.part}`}
                type="button"
                aria-label={`${copy.edit}: ${(scene?.words[tap.key]?.text[tap.part] ?? "").replace(/\n/g, " ")}`}
                data-testid={`wrap-line-${tap.key}`}
                style={{ left: `${tap.left}%`, top: `${tap.top}%`, width: `${tap.width}%`, height: `${tap.height}%` }}
                onClick={() => (tap.key.startsWith("c:") ? setEditing(tap.key.slice(2)) : swapLines([tap.key]))}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="od-wrap-dots">
        <button type="button" aria-label={copy.prev} onClick={() => go(-1)} disabled={at === 0}>
          ‹
        </button>
        <span aria-hidden>
          {slides.map((i) => (
            <i key={i} className={i === at ? "is-on" : undefined} />
          ))}
        </span>
        <button type="button" aria-label={copy.next} onClick={() => go(1)} disabled={at >= slides.length - 1}>
          ›
        </button>
      </div>
      {scene && notes ? (
        <>
          <div className="od-wrap-tools">
            <button type="button" onClick={() => swapLines([...new Set(tapsOf(layout[at] ?? layout[0]!).map((tap) => tap.key))])} data-testid="wrap-lines-swap">
              {copy.lines}
            </button>
            {!album && at === slides.length - 1 ? (
              <button type="button" onClick={() => setRevealing(true)} data-testid="wrap-reveal-again">
                {copy.again}
              </button>
            ) : null}
            {scene.order.length > 1 && at === 0 ? (
              <button type="button" onClick={swapCover} data-testid="wrap-cover-swap">
                {copy.swap}
              </button>
            ) : null}
          </div>
          <p className="od-wrap-note" data-testid="wrap-note">
            {notes.saved < scene.order.length ? copy.keep : copy.hint}
          </p>
        </>
      ) : null}
      <div className="od-recap-bar">
        <button type="button" className="od-recap-icon" aria-label={copy.map} onClick={onMap}>
          ←
        </button>
        <OdPill className="is-ink" onClick={save} disabled={!scene} data-testid="wrap-save">
          {copy.save}
        </OdPill>
        <OdPill onClick={album ? onMap : onNext}>{album ? copy.walk : copy.more}</OdPill>
      </div>
      {job ? (
        <SaveDialog
          job={job}
          locale={locale}
          onClose={() => setJob(null)}
          onDone={(ok, kind) => {
            pilotLog("wrap_download", { step: "wrap", payload: { ok, kind, ...(album ? { album } : {}) } });
            if (ok && notes && scene) change({ ...notes, saved: scene.order.length });
          }}
        />
      ) : null}
      {editing && scene && notes ? (
        <>
          <div className="od-save-shade" onClick={() => setEditing(null)} aria-hidden />
          <div className="od-ink-dl od-line" role="dialog" aria-modal="true" aria-label={copy.edit} onKeyDown={(event) => event.key === "Escape" && setEditing(null)}>
            <OwnWords
              key={rolls}
              text={scene.words[`c:${editing}`]?.text[0] ?? ""}
              lang={locale}
              onType={(typed) => change(withOwn(notes, `c:${editing}`, typed))}
            />
            <div className="od-line-bar">
              <OdPill onClick={() => {
                  swapLines([`c:${editing}`]);
                  setRolls(rolls + 1);
                }} data-testid="wrap-words-swap">
                {copy.lines}
              </OdPill>
              <OdPill className="is-ink" onClick={() => setEditing(null)} data-testid="wrap-words-done">
                {copy.done}
              </OdPill>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
