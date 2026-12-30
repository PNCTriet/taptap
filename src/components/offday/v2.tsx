"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { LocalizedText } from "@/types/domain";

/**
 * Figma WIREFRAME v2 frame (Thư, demo 7). Screens are laid out at their Figma
 * coordinates in a 402×874 frame; the visible part (y 48..874) is scaled
 * uniformly to fit the screen and centred, so nothing re-flows.
 */
export const FRAME_W = 402;
export const FRAME_H = 874;
const FRAME_TOP = 48;
const VISIBLE_H = FRAME_H - FRAME_TOP;

/** Artboard of a screen: its size, and the part (top..bottom) that has to fit on the phone. */
export interface Artboard {
  w: number;
  h: number;
  top: number;
  bottom: number;
}
const V2_ARTBOARD: Artboard = { w: FRAME_W, h: FRAME_H, top: FRAME_TOP, bottom: FRAME_H };
/** Widest stage on a desktop browser; phones use the full screen. */
const STAGE_MAX_W = 520;
const MAX_SCALE = 1.25;

export const V2_ASSET = (name: string) => `/offday/v2/${name}`;
export const V2_LOGO = "/offday/nhi/logo.png";
export const V2_INK = "#1d1b20";

export type T = (text: LocalizedText) => string;
/** Off Day is Vietnamese only, like Thư's demo. Copy keeps its EN/VI pairs in the data. */
export const vi: T = (text) => text.vi;

export interface Fit {
  /** frame → screen scale */
  s: number;
  /** frame origin on the stage, in screen px */
  left: number;
  top: number;
  /** stage size in screen px */
  W: number;
  H: number;
}

const DEFAULT_FIT: Fit = { s: 1, left: 0, top: -FRAME_TOP, W: FRAME_W, H: VISIBLE_H };
const FitContext = createContext<Fit>(DEFAULT_FIT);

export function useFit(): Fit {
  return useContext(FitContext);
}

/** Stage edges in frame coordinates: the map bleeds to these. */
export function stageBox(fit: Fit) {
  return {
    x: -fit.left / fit.s,
    y: -fit.top / fit.s,
    w: fit.W / fit.s,
    bottom: (fit.H - fit.top) / fit.s,
  };
}

function measure(art: Artboard): Fit {
  const visible = art.bottom - art.top;
  const vv = window.visualViewport;
  const W = Math.min(STAGE_MAX_W, Math.round(vv?.width ?? window.innerWidth));
  const H = Math.round(vv?.height ?? window.innerHeight);
  const s = Math.min(W / art.w, H / visible, MAX_SCALE);
  return { s, left: (W - art.w * s) / 2, top: (H - visible * s) / 2 - art.top * s, W, H };
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function V2Stage({
  children,
  label,
  className = "",
  artboard = V2_ARTBOARD,
}: {
  children: ReactNode;
  label?: string;
  className?: string;
  artboard?: Artboard;
}) {
  const [fit, setFit] = useState<Fit | null>(null);

  useEffect(() => {
    document.documentElement.lang = "vi";
  }, []);

  useIsoLayoutEffect(() => {
    const update = () => setFit(measure(artboard));
    update();
    const late = () => window.setTimeout(update, 160);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", late);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", late);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, [artboard]);

  return (
    <section className={`od-v2 ${className}`} aria-label={label} style={fit ? { width: fit.W } : undefined}>
      {fit ? (
        <FitContext.Provider value={fit}>
          <div className="od-v2-frame" style={{ width: artboard.w, height: artboard.h, transform: `translate(${fit.left}px, ${fit.top}px) scale(${fit.s})` }}>
            {children}
          </div>
        </FitContext.Provider>
      ) : null}
    </section>
  );
}

export function box(x: number, y: number, w?: number, h?: number): CSSProperties {
  return { left: x, top: y, width: w, height: h };
}

export function V2Logo({ x = 155, y = 57, w = 92, h = 42 }: { x?: number; y?: number; w?: number; h?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="od-v2-logo" src={V2_LOGO} alt="offđây" style={box(x, y, w, h)} draggable={false} />;
}

/** One of Thư's exported v2 vectors, stretched to its parent. */
export function V2Bg({ name }: { name: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="od-v2-bg" src={V2_ASSET(name)} alt="" draggable={false} />;
}

export function V2Icon({ name, size, style }: { name: string; size: number; style?: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="od-v2-icon" src={V2_ASSET(name)} alt="" width={size} height={size} style={style} draggable={false} />;
}

/** Dark v2 pill (Hoàn thành / Tiếp tục / Hoàn thành hành trình…). */
export function V2Pill({
  x,
  y,
  w = 220,
  h = 60,
  children,
  onClick,
  disabled,
  testId,
  buttonRef,
  small,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
  small?: boolean;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`od-v2-pill${small ? " sm" : ""}`}
      style={box(x, y, w, h)}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
    >
      {children}
    </button>
  );
}

/** Round 48×48 icon button (Phát lại / Tải xuống). */
export function V2IconButton({ x, y, icon, label, onClick }: { x: number; y: number; icon: string; label: string; onClick: () => void }) {
  return (
    <button type="button" className="od-v2-icbtn" style={box(x, y, 48, 48)} aria-label={label} onClick={onClick}>
      <V2Icon name={icon} size={48} />
    </button>
  );
}

/** Grey wash over the whole stage behind a v2 card. */
export function V2Dim({ coach, onClick, label }: { coach?: boolean; onClick?: () => void; label?: string }) {
  if (onClick) {
    return <button type="button" className={`od-v2-dim${coach ? " coach" : ""}`} aria-label={label} onClick={onClick} />;
  }
  return <div className={`od-v2-dim${coach ? " coach" : ""}`} aria-hidden />;
}
