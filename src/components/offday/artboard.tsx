"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DRAW_SECONDS as OFFDAY_DRAW_SECONDS, type OffdayAnimal } from "@/data/offday/animals";
import {
  BRUSH_COLOR,
  BRUSH_PX,
  BOARD_H,
  BOARD_W,
  composePhotoDrawingDataUrl,
  formatClock,
  roundPoint,
  strokeToPath,
  strokesHitAt,
  strokesToPng,
  type InkColor,
  type Point,
  type Stroke,
} from "@/lib/offday/drawing";
import type { OffdayDrawing } from "@/lib/offday/state";
import { DOODLE_SRC } from "@/data/offday/doodles";
import type { LocalizedText } from "@/types/domain";
import { PhotoStudio, type PhotoBackdrop } from "./photo-studio";
import { V2_LOGO, V2Bg, V2Dim, V2Icon, V2Logo, V2Pill, V2Stage, box } from "./v2";

type Tool = "pen" | "eraser";

type ZoomView = { s: number; x: number; y: number };
const NO_ZOOM: ZoomView = { s: 1, x: 0, y: 0 };
const MAX_ZOOM = 4;
/** Drawing viewport inside the board (.od-v2-canvas: 361×469). */
const VIEW_H = 469;

function clampZoom(v: ZoomView): ZoomView {
  const s = Math.min(MAX_ZOOM, Math.max(1, v.s));
  if (s <= 1.001) return NO_ZOOM;
  return {
    s,
    x: Math.min(0, Math.max(BOARD_W - BOARD_W * s, v.x)),
    y: Math.min(0, Math.max(VIEW_H - VIEW_H * s, v.y)),
  };
}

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
  { card: [42, 515], blob: [117, 690], icon: ["pen_coach.svg", 133, 698, 40], text: { en: "Pen:\nthe tool you draw with", vi: "Bút vẽ:\nVật phẩm giúp bạn vẽ" } },
  { card: [42, 515], blob: [197, 690], icon: ["eraser_coach.svg", 213, 698, 40], text: { en: "Eraser:\nremoves one stroke at a time", vi: "Tẩy xóa:\nXóa theo từng nét" } },
  { card: [42, 515], blob: [37, 690], icon: ["undo_coach.svg", 53, 698, 40], text: { en: "Undo\nGo back one step", vi: "Hoàn tác\nQuay lại thao tác trước" } },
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
  const [inkColor, setInkColor] = useState<InkColor>(BRUSH_COLOR);
  const [backdrop, setBackdrop] = useState<PhotoBackdrop | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [hint, setHint] = useState(false);
  const hintSrc = DOODLE_SRC[animal.id];
  const steps = hintSrc ? COACH_STEPS : COACH_STEPS.filter((step) => !step.hint);
  // coach: index into steps, null = drawing
  const [coach, setCoach] = useState<number | null>(showOnboarding ? 0 : null);
  const [remaining, setRemaining] = useState(OFFDAY_DRAW_SECONDS);

  const canvasRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  // Board zoom (họp 4/12: "phần vẽ phải zoom to hơn"): pinch with two fingers or use the wheel;
  // one finger keeps drawing. The view is in board px (361×469), origin top-left.
  const [zoom, setZoom] = useState<ZoomView>(NO_ZOOM);
  const zoomRef = useRef<ZoomView>(NO_ZOOM);
  zoomRef.current = zoom;
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; mid0: { x: number; y: number }; view0: ZoomView } | null>(null);
  const blockDraw = useRef(false);
  const drawingRef = useRef<{ active: boolean; stroke: Stroke | null; erased: boolean }>({ active: false, stroke: null, erased: false });
  const strokesRef = useRef<Stroke[]>([]);
  strokesRef.current = strokes;
  const backdropRef = useRef<PhotoBackdrop | null>(null);
  backdropRef.current = backdrop;
  const elapsedMsRef = useRef(0);
  const lastTickRef = useRef<number | null>(null);
  const submitted = useRef(false);

  const submit = useCallback(
    async (auto: boolean) => {
      if (submitted.current) return;
      submitted.current = true;
      if (lastTickRef.current !== null && !studioOpen) {
        elapsedMsRef.current += Date.now() - lastTickRef.current;
        lastTickRef.current = null;
      }
      const used = elapsedMsRef.current / 1000;
      // Strokes are rasterised at the v2 board size, so the 12px brush keeps its weight.
      const width = BOARD_W;
      const height = BOARD_H;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const dataUrl = strokesToPng(strokesRef.current, width, height, dpr);
      const activeBackdrop = backdropRef.current;
      const photoDataUrl = activeBackdrop
        ? await composePhotoDrawingDataUrl({
            photoSrc: activeBackdrop.src,
            filterId: activeBackdrop.filterId,
            frame: activeBackdrop.frame,
            strokes: strokesRef.current,
            widthPx: width,
            heightPx: height,
            dpr,
          })
        : undefined;
      onSubmit(animal.id, {
        dataUrl,
        ...(photoDataUrl ? { photoDataUrl, filterId: activeBackdrop!.filterId, frame: activeBackdrop!.frame } : {}),
        // Same rule as demo-v5: at least 1s; a timeout counts as the full 60s.
        durationSec: auto ? OFFDAY_DRAW_SECONDS : Math.max(1, Math.round(used)),
        autoSubmit: auto,
        createdAt: new Date().toISOString(),
      });
    },
    [animal.id, onSubmit, studioOpen]
  );

  // Timer runs only once onboarding is over and pauses while camera/filter studio is open.
  useEffect(() => {
    if (coach !== null || studioOpen) {
      if (lastTickRef.current !== null) {
        elapsedMsRef.current += Date.now() - lastTickRef.current;
        lastTickRef.current = null;
      }
      return;
    }
    lastTickRef.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const totalElapsed = elapsedMsRef.current + (lastTickRef.current ? now - lastTickRef.current : 0);
      const left = OFFDAY_DRAW_SECONDS - totalElapsed / 1000;
      setRemaining(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(id);
        void submit(true);
      }
    }, 200);
    return () => {
      if (lastTickRef.current !== null) {
        elapsedMsRef.current += Date.now() - lastTickRef.current;
        lastTickRef.current = null;
      }
      window.clearInterval(id);
    };
  }, [coach, studioOpen, submit]);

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

  /** Pointer position inside the board viewport, in board px. */
  const local = (e: { clientX: number; clientY: number }) => {
    const r = boardRef.current!.getBoundingClientRect();
    const k = r.width / BOARD_W;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  };

  const setView = (next: ZoomView) => {
    const v = clampZoom(next);
    zoomRef.current = v;
    setZoom(v);
  };

  const startPinch = () => {
    const pts = [...touches.current.values()];
    if (pts.length < 2) return;
    const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }];
    // The first finger may have begun a stroke a moment before the second landed: drop it.
    const d = drawingRef.current;
    if (d.active && d.stroke && d.stroke.points.length < 12) {
      setHistory((h) => {
        if (h.length === 0) return h;
        const prev = h[h.length - 1]!;
        strokesRef.current = prev;
        setStrokes(prev);
        return h.slice(0, -1);
      });
    }
    drawingRef.current = { active: false, stroke: null, erased: false };
    blockDraw.current = true;
    pinch.current = {
      d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)),
      mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      view0: zoomRef.current,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (coach !== null || submitted.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, local(e));
    if (touches.current.size >= 2) {
      startPinch();
      return;
    }
    if (blockDraw.current) return;
    const p = toPoint(e);
    drawingRef.current = { active: true, stroke: null, erased: false };
    if (tool === "eraser") {
      eraseAt(p);
      return;
    }
    const stroke: Stroke = { points: [p], color: inkColor };
    drawingRef.current.stroke = stroke;
    setHistory((h) => [...h, strokesRef.current]);
    const next = [...strokesRef.current, stroke];
    strokesRef.current = next;
    setStrokes(next);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, local(e));
    const pz = pinch.current;
    if (pz && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const ns = Math.min(MAX_ZOOM, Math.max(1, (pz.view0.s * Math.hypot(a.x - b.x, a.y - b.y)) / pz.d0));
      const cx = (pz.mid0.x - pz.view0.x) / pz.view0.s;
      const cy = (pz.mid0.y - pz.view0.y) / pz.view0.s;
      setView({ s: ns, x: mid.x - cx * ns, y: mid.y - cy * ns });
      return;
    }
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
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.004 / zoomRef.current.s) return;
    const updated: Stroke = { points: [...s.points, p], color: s.color };
    d.stroke = updated;
    const next = [...strokesRef.current.slice(0, -1), updated];
    strokesRef.current = next;
    setStrokes(next);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
    // After a pinch, wait for every finger to lift before drawing again.
    if (touches.current.size === 0) blockDraw.current = false;
    drawingRef.current = { active: false, stroke: null, erased: false };
  };

  const onWheel = (e: React.WheelEvent) => {
    if (coach !== null) return;
    const p = local(e);
    const v = zoomRef.current;
    const ns = Math.min(MAX_ZOOM, Math.max(1, v.s * Math.exp(-e.deltaY * 0.0025)));
    const k = ns / v.s;
    setView({ s: ns, x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k });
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

  const progress = (remaining / OFFDAY_DRAW_SECONDS) * 100;
  const warn = coach === null && remaining <= 10;
  const step = coach !== null ? steps[coach] : null;
  const last = coach !== null && coach >= steps.length - 1;
  const aspect = BOARD_H / BOARD_W;

  return (
    <V2Stage label={t({ en: "Drawing board", vi: "Bảng vẽ" })}>
      <V2Logo />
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
        {hintSrc ? (
          <button type="button" className="bulb" role="switch" aria-checked={hint} aria-label={t({ en: "Hint", vi: "Gợi ý" })} onClick={() => setHint((v) => !v)}>
            <V2Icon name={hint ? "bulb_on.svg" : "bulb.svg"} size={24} />
          </button>
        ) : null}
        <div
          ref={boardRef}
          className={`od-v2-canvas${tool === "eraser" ? " erasing" : ""}${backdrop ? " has-photo" : ""}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          data-testid="od-canvas"
          data-zoom={zoom.s.toFixed(2)}
        >
          <div
            ref={canvasRef}
            className="od-v2-zoom"
            style={{ transform: zoom.s === 1 ? undefined : `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})` }}
          >
            {backdrop ? (
              backdrop.frame ? (
                <div className="od-v2-photo-frame is-board" aria-hidden>
                  <div className="od-v2-photo-frame-head">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={V2_LOGO} alt="" />
                  </div>
                  <div className="od-v2-photo-frame-win">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={backdrop.gradedSrc} alt="" />
                  </div>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="od-v2-board-photo" src={backdrop.gradedSrc} alt="" aria-hidden />
              )
            ) : null}
            {!backdrop && hint && hintSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="hint" src={hintSrc} alt="" aria-hidden />
            ) : null}
            {!backdrop && strokes.length === 0 && coach === null ? (
              <div className="od-v2-board-tip" aria-hidden>
                Vẽ tay hoặc bấm 📷 chụp ảnh con vật
              </div>
            ) : null}
            <svg className="ink" viewBox={`0 0 1 ${aspect}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
              <g fill="none" strokeWidth={BRUSH_PX / BOARD_W} strokeLinecap="round" strokeLinejoin="round">
                {strokes.map((s, i) => (
                  <path key={i} d={strokeToPath(s)} stroke={s.color ?? BRUSH_COLOR} />
                ))}
              </g>
            </svg>
          </div>
          {backdrop ? (
            <div className="od-v2-photo-actions" onPointerDown={(e) => e.stopPropagation()}>
              <button type="button" className="od-v2-photo-chip" onClick={() => setStudioOpen(true)}>
                Đổi ảnh / Filter
              </button>
              <button
                type="button"
                className="od-v2-photo-chip"
                aria-label="Xóa ảnh nền"
                onClick={() => {
                  setBackdrop(null);
                  setInkColor("#111111");
                }}
              >
                ×
              </button>
            </div>
          ) : null}
          <div
            className="od-v2-ink-switch"
            role="group"
            aria-label="Màu bút vẽ"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`swatch white${inkColor === "#ffffff" ? " is-on" : ""}`}
              aria-label="Bút màu trắng"
              aria-pressed={inkColor === "#ffffff"}
              onClick={() => {
                setTool("pen");
                setInkColor("#ffffff");
              }}
            />
            <button
              type="button"
              className={`swatch black${inkColor === "#111111" ? " is-on" : ""}`}
              aria-label="Bút màu đen"
              aria-pressed={inkColor === "#111111"}
              onClick={() => {
                setTool("pen");
                setInkColor("#111111");
              }}
            />
          </div>
        </div>
        {zoom.s > 1.02 ? (
          <button type="button" className="od-v2-zoomreset" onClick={() => setView(NO_ZOOM)} data-testid="od-zoom-reset">
            {`${zoom.s.toFixed(1)}× · Thu nhỏ`}
          </button>
        ) : null}
        <button type="button" className="tool" style={{ left: 38 }} aria-label={t({ en: "Undo", vi: "Hoàn tác" })} onClick={undo} disabled={coach === null && history.length === 0}>
          <V2Icon name="undo.svg" size={40} />
        </button>
        <button type="button" className="tool" style={{ left: 118 }} aria-pressed={tool === "pen"} aria-label={t({ en: "Pen", vi: "Bút vẽ" })} onClick={() => setTool("pen")}>
          <V2Icon name={tool === "pen" ? "pen_sel.svg" : "pen.svg"} size={40} />
        </button>
        <button type="button" className="tool" style={{ left: 198 }} aria-pressed={tool === "eraser"} aria-label={t({ en: "Eraser", vi: "Tẩy" })} onClick={() => setTool("eraser")}>
          <V2Icon name={tool === "eraser" ? "eraser_sel.svg" : "eraser.svg"} size={40} />
        </button>
        <button
          type="button"
          className="tool"
          style={{ left: 278 }}
          aria-label="Chụp ảnh"
          onClick={() => setStudioOpen(true)}
        >
          <CameraToolIcon active={Boolean(backdrop)} />
        </button>
      </div>

      <V2Pill x={91} y={782} onClick={() => void submit(false)}>
        {t({ en: "Finish", vi: "Hoàn thành" })}
      </V2Pill>

      {studioOpen ? (
        <PhotoStudio
          initial={backdrop}
          onCancel={() => setStudioOpen(false)}
          onConfirm={(next) => {
            setBackdrop(next);
            setTool("pen");
            setInkColor("#ffffff");
            setStudioOpen(false);
          }}
        />
      ) : null}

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

function CameraToolIcon({ active }: { active: boolean }) {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden>
      {active ? <circle cx="20" cy="20" r="18" fill="#1d1b20" fillOpacity="0.1" /> : null}
      <path
        d="M9.5 14.5C9.5 13.12 10.62 12 12 12H14.5L16.1 9.8C16.48 9.3 17.07 9 17.7 9H22.3C22.93 9 23.52 9.3 23.9 9.8L25.5 12H28C29.38 12 30.5 13.12 30.5 14.5V27.5C30.5 28.88 29.38 30 28 30H12C10.62 30 9.5 28.88 9.5 27.5V14.5Z"
        stroke="#1d1b20"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="20.5" r="4.8" stroke="#1d1b20" strokeWidth="2.3" />
    </svg>
  );
}
