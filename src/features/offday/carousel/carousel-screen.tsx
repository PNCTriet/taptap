"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { OdLogo, OdPill } from "@/components/offday/ink";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { paintSlide, slideLayers, type SlideLayers } from "@/features/offday/carousel/paint";
import { SLIDE_H, SLIDE_W } from "@/features/offday/carousel/plan";
import { SaveDialog, type SaveJob } from "@/features/offday/carousel/save-dialog";
import {
  cutCover,
  findCover,
  loadWrapScene,
  readCoverChoice,
  saveCoverChoice,
  type Cover,
  type CoverChoice,
  type LoadedWrap,
  type WrapScene,
} from "@/features/offday/carousel/scene";
import type { Picture } from "@/lib/offday/canvas-kit";
import type { OffdayTour } from "@/features/offday/wrapped/tour";
import type { OffdayState } from "@/lib/offday/state";
import { pilotLog } from "@/lib/offday/pilot-track";

const COPY = {
  vi: { head: "Wrap của bạn xong rồi nè,\nvuốt qua coi thử!", making: "Đang ghép wrap từ ảnh của bạn…", strip: "Wrap của bạn, vuốt ngang để xem", prev: "Slide trước", next: "Slide sau", save: "Lưu đăng IG", more: "Tiếp tục", map: "Về bản đồ", swap: "Đổi ảnh bìa", cutOn: "Tách nền: bật", cutOff: "Tách nền: tắt", cutting: "Đang tách nền…", whole: "Không tách được người, dùng nguyên ảnh." },
  en: { head: "Your wrap is ready,\nswipe through it!", making: "Putting your photos together…", strip: "Your wrap, swipe sideways", prev: "Previous slide", next: "Next slide", save: "Save for IG", more: "Continue", map: "Back to the map", swap: "Change cover photo", cutOn: "Cut-out: on", cutOff: "Cut-out: off", cutting: "Cutting out…", whole: "No one to cut out here, so the whole photo stays." },
} as const;

/** Slides are drawn at this share of 1080x1350 on screen; files are always full size. */
const VIEW = 0.7;

/** The wrap: a swipeable strip built from the visitor's own photos. */
export function CarouselScreen({
  state,
  tour,
  locale,
  onMap,
  onNext,
}: {
  state: OffdayState;
  tour: OffdayTour;
  locale: "en" | "vi";
  onMap: () => void;
  onNext: () => void;
}) {
  const copy = COPY[locale];
  const reduced = usePrefersReducedMotion();
  const [loaded, setLoaded] = useState<LoadedWrap | null>(null);
  const [choice, setChoice] = useState<CoverChoice>({ id: null, cut: true });
  const [cover, setCover] = useState<Cover | null>(null);
  const [cutting, setCutting] = useState(false);
  const [at, setAt] = useState(0);
  const [job, setJob] = useState<SaveJob | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const autoRef = useRef<Promise<Cover> | null>(null);
  const cutsRef = useRef(new Map<string, Picture>());
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);

  const stops = useMemo(() => loaded?.scene.plan.mids.flat() ?? [], [loaded]);
  const scene = useMemo<WrapScene | null>(() => (loaded ? { ...loaded.scene, ...cover } : null), [loaded, cover]);

  useEffect(() => {
    let active = true;
    void loadWrapScene(state, tour).then((next) => {
      if (!active) return;
      autoRef.current = null;
      cutsRef.current.clear();
      setCover(null);
      setChoice(readCoverChoice(next.scene.plan.mids.flat()));
      setLoaded(next);
    });
    return () => {
      active = false;
    };
  }, [state, tour]);

  // The whole photo shows at once; the cut-out takes its place when it is ready.
  useEffect(() => {
    if (!loaded) return;
    let active = true;
    const { id, cut } = choice;
    if (id) setCover({ coverId: id, person: cutsRef.current.get(id) ?? null });
    if (!cut) {
      setCutting(false);
      setCover((now) => ({ coverId: id ?? now?.coverId ?? loaded.scene.coverId, person: null }));
      return;
    }
    void (async () => {
      setCutting(true);
      let next: Cover;
      if (id) {
        const person = cutsRef.current.get(id) ?? (await cutCover(loaded, id));
        if (person) cutsRef.current.set(id, person);
        next = { coverId: id, person };
      } else {
        autoRef.current ??= findCover(loaded);
        next = await autoRef.current;
      }
      if (!active) return;
      setCover(next);
      setCutting(false);
    })();
    return () => {
      active = false;
    };
  }, [loaded, choice]);

  const choose = (next: CoverChoice) => {
    setChoice(next);
    saveCoverChoice(next);
  };
  const swapCover = () => {
    const now = stops.indexOf(scene?.coverId ?? "");
    choose({ ...choice, id: stops[(now + 1) % stops.length] ?? null });
  };

  // Only the slides in view are painted. The loop pauses while files are being made.
  useEffect(() => {
    if (!scene || job) return;
    const layers: SlideLayers[] = [];
    let raf = 0;
    let last = 0;
    const started = performance.now();
    const paint = (now: number) => {
      if (!reduced) raf = requestAnimationFrame(paint);
      if (now - last < 1000 / 31) return;
      last = now;
      const strip = stripRef.current;
      if (!strip) return;
      const place = strip.scrollLeft / Math.max(1, strip.clientWidth);
      for (let i = 0; i < scene.plan.slides; i++) {
        if (!reduced && Math.abs(i - place) >= 1) continue;
        const ctx = canvasRefs.current[i]?.getContext("2d");
        if (!ctx) continue;
        layers[i] ??= slideLayers(scene, i, VIEW);
        paintSlide(ctx, scene, layers[i]!, i, reduced ? 0 : Math.max(0, now - started) / 1000, VIEW, locale);
      }
    };
    if (reduced) paint(1000);
    else raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [scene, reduced, locale, job]);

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
      stem: "offday-wrap",
      paints: slides.map((i) => {
        let layers: SlideLayers | null = null;
        return (ctx: CanvasRenderingContext2D, t: number) => {
          layers ??= slideLayers(scene, i, 1);
          paintSlide(ctx, scene, layers, i, t, 1, locale);
        };
      }),
    });
  };

  return (
    <div className="od-ink od-recap od-wrap" data-testid="wrapped-carousel" data-person={cutting ? "finding" : scene?.person ? "cut" : "photo"} data-cover={scene?.coverId ?? undefined}>
      <div className="od-recap-head">
        <OdLogo />
      </div>
      <h1 className="od-wrap-head">{scene ? copy.head : copy.making}</h1>
      <div
        ref={stripRef}
        className="od-wrap-strip"
        tabIndex={0}
        role="region"
        aria-label={copy.strip}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
      >
        {slides.map((i) => (
          <canvas
            key={i}
            ref={(el) => {
              canvasRefs.current[i] = el;
            }}
            width={SLIDE_W * VIEW}
            height={SLIDE_H * VIEW}
            data-testid={`wrap-slide-${i + 1}`}
          />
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
      {stops.length && at === 0 ? (
        <div className="od-wrap-cover">
          {stops.length > 1 ? (
            <button type="button" onClick={swapCover} data-testid="wrap-cover-swap">
              {copy.swap}
            </button>
          ) : null}
          <button
            type="button"
            aria-pressed={choice.cut}
            onClick={() => choose({ id: choice.id ?? scene?.coverId ?? null, cut: !choice.cut })}
            data-testid="wrap-cover-cut"
          >
            {choice.cut ? copy.cutOn : copy.cutOff}
          </button>
          <p role="status">{!choice.cut ? "" : cutting ? copy.cutting : scene?.person ? "" : copy.whole}</p>
        </div>
      ) : null}
      <div className="od-recap-bar">
        <button type="button" className="od-recap-icon" aria-label={copy.map} onClick={onMap}>
          ←
        </button>
        <OdPill yellow onClick={save} disabled={!scene} data-testid="wrap-save">
          {copy.save}
        </OdPill>
        <OdPill onClick={onNext}>{copy.more}</OdPill>
      </div>
      {job ? (
        <SaveDialog
          job={job}
          locale={locale}
          onClose={() => setJob(null)}
          onDone={(ok, kind) => pilotLog("wrap_download", { step: "wrap", payload: { ok, kind } })}
        />
      ) : null}
    </div>
  );
}
