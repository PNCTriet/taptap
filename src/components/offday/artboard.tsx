"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { DRAW_SECONDS as OFFDAY_DRAW_SECONDS, type OffdayAnimal } from "@/data/offday/animals";
import {
  BRUSH_PX,
  BOARD_H,
  BOARD_W,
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
import { DOODLE_SRC } from "@/lib/offday/story";
import type { LocalizedText } from "@/types/domain";
import { V2Bg, V2Dim, V2Icon, V2Locale, V2Logo, V2Pill, V2Stage, box } from "./v2";

type Tool = "pen" | "eraser";

/**
 * "Quét mã lần đầu" + Hướng dẫn 2–6 from WIREFRAME v2. card / blob / icon are
 * Figma positions in the 402×874 frame; the highlighted tool is redrawn above the dim.
 */
const COACH_STEPS: {
  text: LocalizedText;
  card: [number, number];
  lift?: "timebar";
  blob?: [number, number];
  icon?: [string, number, number, number];
  hint?: boolean;
}[] = [
  { card: [45, 350], text: { en: "You have 60 seconds to draw\nthe animal at each enclosure", vi: "Bạn có 60 giây để vẽ\ncon vật ở mỗi chuồng" } },
  { card: [45, 197], lift: "timebar", text: { en: "Countdown:\nthe time you have left", vi: "Thanh đếm ngược:\nThời gian còn lại của bạn" } },
  { card: [42, 515], blob: [164, 690], icon: ["pen_coach.svg", 180, 698, 40], text: { en: "Pen:\nthe tool you draw with", vi: "Bút vẽ:\nVật phẩm giúp bạn vẽ" } },
  { card: [42, 515], blob: [266, 690], icon: ["eraser_coach.svg", 282, 698, 40], text: { en: "Eraser:\nremoves one stroke at a time", vi: "Tẩy xóa:\nXóa theo từng nét" } },
  { card: [42, 515], blob: [62, 690], icon: ["undo_coach.svg", 78, 698, 40], text: { en: "Undo\nGo back one step", vi: "Hoàn tác\nQuay lại thao tác trước" } },
  { card: [43, 273], blob: [297, 195], icon: ["bulb_coach.svg", 321, 211, 24], hint: true, text: { en: "Hint\nThe outline of each animal", vi: "Gợi ý\nNét vẽ các con vật" } },
];

interface ArtboardProps {
  animal: OffdayAnimal;
  /** "1/12": this drawing's place in the collection. */
  count: string;
  showOnboarding: boolean;
  t: (text: LocalizedText) => string;
  onOnboarded: () => void;
  onSubmit: (animalId: string, drawing: OffdayDrawing) => void;
}

export function Artboard({ animal, count, showOnboarding, t, onOnboarded, onSubmit }: ArtboardProps) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [history, setHistory] = useState<Stroke[][]>([]);
  const [tool, setTool] = useState<Tool>("pen");
  const [hint, setHint] = useState(false);
  const hintSrc = DOODLE_SRC[animal.id];
  const steps = hintSrc ? COACH_STEPS : COACH_STEPS.filter((step) => !step.hint);
  // coach: index into steps, null = drawing
  const [coach, setCoach] = useState<number | null>(showOnboarding ? 0 : null);
  const [remaining, setRemaining] = useState(OFFDAY_DRAW_SECONDS);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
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
      // Strokes are rasterised at the v2 board size, so the 12px brush keeps its weight.
      const width = BOARD_W;
      const height = BOARD_H;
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
  const step = coach !== null ? steps[coach] : null;
  const last = coach !== null && coach >= steps.length - 1;
  const aspect = BOARD_H / BOARD_W;

  return (
    <V2Stage label={t({ en: "Drawing board", vi: "Bảng vẽ" })}>
      <V2Logo />
      <V2Locale />
      <div className={`od-v2-abs od-v2-timebar${step?.lift ? " lift" : ""}`} role="timer" aria-label={t({ en: "Time left", vi: "Thời gian còn lại" })}>
        <V2Bg name="timebar.svg" />
        <span className={`num${warn ? " warn" : ""}`} aria-live={warn ? "polite" : "off"}>
          {formatClock(remaining)}
        </span>
        <span className="track">
          <i className="fill" style={{ width: `${progress}%` }} />
        </span>
      </div>

      <div className="od-v2-abs od-v2-board">
        <V2Bg name="board.svg" />
        <span className="count">{count}</span>
        <h1 className="name" style={{ margin: 0, fontWeight: 700 }}>{t(animal.name)}</h1>
        <button
          type="button"
          className="photo"
          aria-pressed={Boolean(photoUrl)}
          aria-label={photoUrl ? t({ en: "Remove photo", vi: "Bỏ ảnh" }) : t({ en: "Start from a photo", vi: "Vẽ trên ảnh" })}
          onClick={photoUrl ? clearPhoto : openCamera}
        >
          <V2Icon name="ic_photo.svg" size={24} />
        </button>
        {hintSrc ? (
          <button type="button" className="bulb" role="switch" aria-checked={hint} aria-label={t({ en: "Hint", vi: "Gợi ý" })} onClick={() => setHint((v) => !v)}>
            <V2Icon name={hint ? "bulb_on.svg" : "bulb.svg"} size={24} />
          </button>
        ) : null}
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
          className={`od-v2-canvas${tool === "eraser" ? " erasing" : ""}`}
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
          {hint && hintSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="hint" src={hintSrc} alt="" aria-hidden />
          ) : null}
          <svg className="ink" viewBox={`0 0 1 ${aspect}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
            <g fill="none" stroke="#111" strokeWidth={BRUSH_PX / BOARD_W} strokeLinecap="round" strokeLinejoin="round">
              {strokes.map((s, i) => (
                <path key={i} d={strokeToPath(s)} />
              ))}
            </g>
          </svg>
        </div>
        <button type="button" className="tool" style={{ left: 63 }} aria-label={t({ en: "Undo", vi: "Hoàn tác" })} onClick={undo} disabled={coach === null && history.length === 0}>
          <V2Icon name="undo.svg" size={40} />
        </button>
        <button type="button" className="tool" style={{ left: 165 }} aria-pressed={tool === "pen"} aria-label={t({ en: "Pen", vi: "Bút vẽ" })} onClick={() => setTool("pen")}>
          <V2Icon name={tool === "pen" ? "pen_sel.svg" : "pen.svg"} size={40} />
        </button>
        <button type="button" className="tool" style={{ left: 267 }} aria-pressed={tool === "eraser"} aria-label={t({ en: "Eraser", vi: "Tẩy" })} onClick={() => setTool("eraser")}>
          <V2Icon name={tool === "eraser" ? "eraser_sel.svg" : "eraser.svg"} size={40} />
        </button>
      </div>

      <V2Pill x={91} y={782} onClick={() => submit(false)}>
        {t({ en: "Finish", vi: "Hoàn thành" })}
      </V2Pill>

      {step && coach !== null ? (
        <CoachMark
          key={coach}
          text={t(step.text)}
          card={step.card}
          blob={step.blob}
          icon={step.icon}
          index={coach}
          total={steps.length}
          last={last}
          skipLabel={t({ en: "Skip", vi: "Bỏ qua" })}
          nextLabel={last ? t({ en: "Start", vi: "Bắt đầu" }) : t({ en: "Next", vi: "Tiếp tục" })}
          onNext={() => (last ? finishOnboarding() : setCoach(coach + 1))}
          onSkip={() => finishOnboarding()}
        />
      ) : null}
    </V2Stage>
  );
}

function CoachMark({
  text,
  card,
  blob,
  icon,
  index,
  total,
  last,
  skipLabel,
  nextLabel,
  onNext,
  onSkip,
}: {
  text: string;
  card: [number, number];
  blob?: [number, number];
  icon?: [string, number, number, number];
  index: number;
  total: number;
  last: boolean;
  skipLabel: string;
  nextLabel: string;
  onNext: () => void;
  onSkip: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <V2Dim coach />
      {blob ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="od-v2-bg od-v2-coach-hl" src="/offday/v2/coach_blob.svg" alt="" style={box(blob[0], blob[1], 71, 56)} />
      ) : null}
      {icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="od-v2-bg od-v2-coach-hl" src={`/offday/v2/${icon[0]}`} alt="" style={{ ...box(icon[1], icon[2], icon[3], icon[3]), zIndex: 34 }} />
      ) : null}
      <div className="od-v2-card od-v2-coach-card" style={box(card[0], card[1])} role="dialog" aria-modal="true" aria-labelledby="od-coach-text">
        <V2Bg name="coach_card.svg" />
        <div className="dots" aria-label={`${index + 1} / ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={i === index ? "on" : ""} />
          ))}
        </div>
        <p id="od-coach-text" style={{ left: 30, top: 39, width: 251 }}>{text}</p>
        {last ? null : (
          <button type="button" className="od-v2-link" style={box(52, 94, 80, 38)} onClick={onSkip}>
            {skipLabel}
          </button>
        )}
        <V2Pill x={last ? 101 : 155} y={94} w={108} h={38} small onClick={onNext} buttonRef={nextRef}>
          {nextLabel}
        </V2Pill>
      </div>
    </>
  );
}
