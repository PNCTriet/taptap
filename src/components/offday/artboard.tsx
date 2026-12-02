"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import { Eraser, Pencil, Undo2 } from "lucide-react";
import { DRAW_SECONDS as OFFDAY_DRAW_SECONDS, type OffdayAnimal } from "@/data/offday/animals";
import {
  BRUSH_PX,
  compressPhoto,
  compositePhotoDrawing,
  formatClock,
  hasInk,
  roundPoint,
  strokeToPath,
  strokesHitAt,
  strokesToPng,
  type Point,
  type Stroke,
} from "@/lib/offday/drawing";
import type { OffdayDrawing } from "@/lib/offday/state";
import type { LocalizedText } from "@/types/domain";

type Tool = "pen" | "eraser";
type CoachTarget = "timebar" | "pen" | "undo" | "eraser" | "done";

const COACH_STEPS: { target: CoachTarget; text: LocalizedText; shape: "pill" | "circle" }[] = [
  { target: "timebar", shape: "pill", text: { en: "Your remaining time", vi: "Thời gian còn lại của bạn" } },
  { target: "pen", shape: "circle", text: { en: "Use this to draw", vi: "Dùng để vẽ" } },
  { target: "undo", shape: "circle", text: { en: "Undo what you just drew", vi: "Hoàn tác phần bạn vừa vẽ" } },
  { target: "eraser", shape: "circle", text: { en: "Use this to erase", vi: "Dùng để xóa" } },
  { target: "done", shape: "pill", text: { en: "Tap when your drawing is finished", vi: "Dùng khi bạn đã hoàn thành bức vẽ" } },
];

interface ArtboardProps {
  animal: OffdayAnimal;
  showOnboarding: boolean;
  t: (text: LocalizedText) => string;
  onOnboarded: () => void;
  onSubmit: (animalId: string, drawing: OffdayDrawing) => void;
}

export function Artboard({ animal, showOnboarding, t, onOnboarded, onSubmit }: ArtboardProps) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [history, setHistory] = useState<Stroke[][]>([]);
  const [tool, setTool] = useState<Tool>("pen");
  const [hint, setHint] = useState(false);
  // coach: -1 = intro card, 0..4 = coach marks, null = drawing
  const [coach, setCoach] = useState<number | null>(showOnboarding ? -1 : null);
  const [remaining, setRemaining] = useState(OFFDAY_DRAW_SECONDS);
  const [aspect, setAspect] = useState(1.4);
  const [canvasWidth, setCanvasWidth] = useState(358);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const refs = {
    timebar: useRef<HTMLDivElement>(null),
    pen: useRef<HTMLButtonElement>(null),
    undo: useRef<HTMLButtonElement>(null),
    eraser: useRef<HTMLButtonElement>(null),
    done: useRef<HTMLButtonElement>(null),
  };
  const drawingRef = useRef<{ active: boolean; stroke: Stroke | null; erased: boolean }>({ active: false, stroke: null, erased: false });
  const strokesRef = useRef<Stroke[]>([]);
  strokesRef.current = strokes;
  const startedAt = useRef<number | null>(null);
  const submitted = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLImageElement | null>(null);

  const submit = useCallback(
    (auto: boolean) => {
      if (submitted.current) return;
      submitted.current = true;
      const used = startedAt.current ? (Date.now() - startedAt.current) / 1000 : 0;
      const box = canvasRef.current?.getBoundingClientRect();
      const width = box?.width ?? 358;
      const height = box?.height ?? 500;
      const photo = photoRef.current;
      let dataUrl = strokesToPng(strokesRef.current, width, height, Math.min(2, window.devicePixelRatio || 1));
      if (photo && photo.naturalWidth > 0) {
        try {
          dataUrl = compositePhotoDrawing(photo, photo.naturalWidth, photo.naturalHeight, strokesRef.current, width, height);
        } catch {
          /* keep the ink-only image if the photo cannot be merged */
        }
      }
      onSubmit(animal.id, {
        dataUrl,
        // Same rule as demo-v5: at least 1s; a timeout counts as the full 60s.
        durationSec: auto ? OFFDAY_DRAW_SECONDS : Math.max(1, Math.round(used)),
        autoSubmit: auto,
        createdAt: new Date().toISOString(),
      });
    },
    [animal.id, onSubmit]
  );

  // Timer runs only once onboarding is over.
  useEffect(() => {
    if (coach !== null) return;
    startedAt.current = Date.now();
    const id = window.setInterval(() => {
      const left = OFFDAY_DRAW_SECONDS - (Date.now() - (startedAt.current ?? Date.now())) / 1000;
      setRemaining(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(id);
        submit(true);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [coach, submit]);

  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0) {
        setAspect(r.height / r.width);
        setCanvasWidth(r.width);
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toPoint = (e: React.PointerEvent): Point => {
    const r = canvasRef.current!.getBoundingClientRect();
    return roundPoint([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width]);
  };

  const eraseAt = (p: Point) => {
    const hits = strokesHitAt(strokesRef.current, p, 0.035);
    if (hits.length === 0) return;
    if (!drawingRef.current.erased) {
      setHistory((h) => [...h, strokesRef.current]);
      drawingRef.current.erased = true;
    }
    const next = strokesRef.current.filter((_, i) => !hits.includes(i));
    strokesRef.current = next;
    setStrokes(next);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (coach !== null || submitted.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toPoint(e);
    drawingRef.current = { active: true, stroke: null, erased: false };
    if (tool === "eraser") {
      eraseAt(p);
      return;
    }
    const stroke: Stroke = { points: [p] };
    drawingRef.current.stroke = stroke;
    setHistory((h) => [...h, strokesRef.current]);
    const next = [...strokesRef.current, stroke];
    strokesRef.current = next;
    setStrokes(next);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drawingRef.current;
    if (!d.active) return;
    const p = toPoint(e);
    if (tool === "eraser") {
      eraseAt(p);
      return;
    }
    const s = d.stroke;
    if (!s) return;
    const last = s.points[s.points.length - 1]!;
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.004) return;
    const updated: Stroke = { points: [...s.points, p] };
    d.stroke = updated;
    const next = [...strokesRef.current.slice(0, -1), updated];
    strokesRef.current = next;
    setStrokes(next);
  };

  const onPointerUp = () => {
    drawingRef.current = { active: false, stroke: null, erased: false };
  };

  const undo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1]!;
      strokesRef.current = prev;
      setStrokes(prev);
      return h.slice(0, -1);
    });
  };

  const finishOnboarding = () => {
    setCoach(null);
    onOnboarded();
  };

  const openCamera = () => fileRef.current?.click();

  const clearPhoto = () => {
    photoRef.current = null;
    setPhotoUrl(null);
  };

  const onPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const url = await compressPhoto(file);
      const img = new Image();
      img.onload = () => {
        photoRef.current = img;
        setPhotoUrl(url);
        if (coach === null && !hasInk(strokesRef.current)) {
          startedAt.current = Date.now();
          setRemaining(OFFDAY_DRAW_SECONDS);
        }
      };
      img.onerror = () => {
        photoRef.current = null;
      };
      img.src = url;
    } catch {
      /* denied, cancelled, or unreadable: stay on the blank canvas */
    }
  };

  const progress = (remaining / OFFDAY_DRAW_SECONDS) * 100;
  const warn = coach === null && remaining <= 10;

  return (
    <section className="od-screen" aria-label={t({ en: "Drawing board", vi: "Bảng vẽ" })}>
      <h1 className="od-draw-title">{t(animal.name)}</h1>
      <div ref={refs.timebar} className="od-timebar" role="timer" aria-label={t({ en: "Time left", vi: "Thời gian còn lại" })}>
        <div className="od-timebar-track">
          <div className="od-timebar-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className={`od-timer${warn ? " warn" : ""}`} aria-live={warn ? "polite" : "off"}>
          {formatClock(remaining)}
        </span>
      </div>

      <div className="od-modes" role="group" aria-label={t({ en: "Canvas", vi: "Bảng vẽ" })}>
        <button type="button" aria-pressed={!photoUrl} onClick={clearPhoto}>
          {t({ en: "Draw", vi: "Vẽ" })}
        </button>
        <button type="button" aria-pressed={Boolean(photoUrl)} onClick={openCamera}>
          {t({ en: photoUrl ? "Retake" : "Photo", vi: photoUrl ? "Chụp lại" : "Ảnh" })}
        </button>
      </div>
      <input
        ref={fileRef}
        className="od-photo-input"
        type="file"
        accept="image/*"
        capture="environment"
        aria-hidden
        tabIndex={-1}
        onChange={(event) => void onPhoto(event)}
      />

      <div
        ref={canvasRef}
        className={`od-canvas${tool === "eraser" ? " erasing" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        data-testid="od-canvas"
      >
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="od-canvas-photo" src={photoUrl} alt="" />
        ) : null}
        {hint && animal.guidePaths.length > 0 ? (
          <svg className="od-hint" viewBox="0 0 512 512" aria-hidden>
            <g fill="none" stroke="#555" strokeWidth={20} strokeLinecap="round" strokeLinejoin="round">
              {animal.guidePaths.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
          </svg>
        ) : null}
        <svg viewBox={`0 0 1 ${aspect}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
          <g fill="none" stroke="#111" strokeWidth={BRUSH_PX / canvasWidth} strokeLinecap="round" strokeLinejoin="round">
            {strokes.map((s, i) => (
              <path key={i} d={strokeToPath(s)} />
            ))}
          </g>
        </svg>
      </div>

      <div className="od-tools">
        <button ref={refs.pen} type="button" className="od-tool" aria-pressed={tool === "pen"} aria-label={t({ en: "Pen", vi: "Bút vẽ" })} onClick={() => setTool("pen")}>
          <Pencil size={20} strokeWidth={1.8} />
        </button>
        <button ref={refs.undo} type="button" className="od-tool" aria-label={t({ en: "Undo", vi: "Hoàn tác" })} onClick={undo} disabled={coach === null && history.length === 0}>
          <Undo2 size={20} strokeWidth={1.8} />
        </button>
        <button ref={refs.eraser} type="button" className="od-tool" aria-pressed={tool === "eraser"} aria-label={t({ en: "Eraser", vi: "Tẩy" })} onClick={() => setTool("eraser")}>
          <Eraser size={20} strokeWidth={1.8} />
        </button>
        {animal.guidePaths.length > 0 ? (
          <button
            type="button"
            role="switch"
            className="od-toggle"
            aria-checked={hint}
            onClick={() => setHint((v) => !v)}
          >
            <span className="sw" />
            {t({ en: "Hint", vi: "Gợi ý" })}
          </button>
        ) : null}
        <button ref={refs.done} type="button" className="od-btn accent od-done" onClick={() => submit(false)}>
          {t({ en: "Finish", vi: "Hoàn thành" })}
        </button>
      </div>

      {coach !== null ? (
        <CoachOverlay
          step={coach}
          animalName={t(animal.name)}
          t={t}
          targets={refs}
          onNext={() => (coach >= COACH_STEPS.length - 1 ? finishOnboarding() : setCoach(coach + 1))}
          onSkip={finishOnboarding}
        />
      ) : null}
    </section>
  );
}

interface CoachOverlayProps {
  step: number;
  animalName: string;
  t: (text: LocalizedText) => string;
  targets: Record<CoachTarget, React.RefObject<HTMLElement | null>>;
  onNext: () => void;
  onSkip: () => void;
}

function CoachOverlay({ step, animalName, t, targets, onNext, onSkip }: CoachOverlayProps) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vh, setVh] = useState(844);
  const [frame, setFrame] = useState<{ left: number; width: number }>({ left: 0, width: 390 });
  const current = step >= 0 ? COACH_STEPS[step] : null;
  const nextRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const measure = () => {
      setVh(window.innerHeight);
      const phone = document.querySelector(".od-phone")?.getBoundingClientRect();
      setFrame(phone ? { left: phone.left, width: phone.width } : { left: 0, width: window.innerWidth });
      setRect(current ? targets[current.target].current?.getBoundingClientRect() ?? null : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [current, targets]);

  useEffect(() => {
    nextRef.current?.focus();
  }, [step]);

  const buttons = (
    <div className="od-row">
      <button type="button" className="od-btn" onClick={onSkip}>
        {t({ en: "Skip", vi: "Bỏ qua" })}
      </button>
      <button ref={nextRef} type="button" className="od-btn accent" onClick={onNext}>
        {t({ en: "Next", vi: "Tiếp theo" })}
      </button>
    </div>
  );

  if (!current) {
    return (
      <div className="od-coach" role="dialog" aria-modal="true" aria-labelledby="od-coach-intro">
        <div className="od-coach-dim" />
        <div className="od-coach-card center">
          <p id="od-coach-intro" className="od-coach-text">
            {t({ en: `You have 60s to draw the ${animalName}`, vi: `Bạn có 60s để vẽ hình con vật ${animalName}` })}
          </p>
          {buttons}
        </div>
      </div>
    );
  }

  const pad = current.shape === "circle" ? 4 : 5;
  const spot = rect
    ? { left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }
    : null;
  const below = rect ? rect.top + rect.height / 2 < vh / 2 : false;
  const gap = 22;
  const cardLeft = frame.left + 16;
  const cardWidth = frame.width - 32;
  const cardStyle: React.CSSProperties = {
    left: cardLeft,
    width: cardWidth,
    right: "auto",
    ...(rect ? (below ? { top: rect.bottom + gap } : { bottom: vh - rect.top + gap }) : { top: "40%" }),
  };
  const arrowLeft = rect ? Math.min(Math.max(rect.left + rect.width / 2 - cardLeft - 9, 18), cardWidth - 36) : 0;

  return (
    <div className="od-coach" role="dialog" aria-modal="true" aria-labelledby="od-coach-text">
      {spot ? (
        <div className="od-coach-spot" style={{ ...spot, borderRadius: current.shape === "circle" ? "50%" : 999 }} />
      ) : (
        <div className="od-coach-dim" />
      )}
      <div className="od-coach-card" style={cardStyle}>
        <p id="od-coach-text" className="od-coach-text">{t(current.text)}</p>
        <div className="od-coach-dots" aria-label={`${step + 1} / ${COACH_STEPS.length}`}>
          {COACH_STEPS.map((_, i) => (
            <span key={i} className={i === step ? "on" : ""} />
          ))}
        </div>
        {buttons}
        {rect ? (
          <span
            className={`od-coach-arrow${below ? " up" : ""}`}
            style={below ? { top: -10, left: arrowLeft } : { bottom: -10, left: arrowLeft }}
          />
        ) : null}
      </div>
    </div>
  );
}
