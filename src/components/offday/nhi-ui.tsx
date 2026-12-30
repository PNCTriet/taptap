"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FRAMES, type ArtFrame } from "@/data/offday/nhi-art";
import { V2Stage, V2_LOGO, type Artboard } from "./v2";

/** Nhi's 2112.ai: every screen is a 440 x 956 artboard. The strip under the island is left out. */
const NHI_ARTBOARD: Artboard = { w: 440, h: 956, top: 58, bottom: 880 };

export const NHI_ASSET = (name: string) => `/offday/nhi/${name}.svg`;

export function at(x: number, y: number, w?: number, h?: number): CSSProperties {
  return { left: x, top: y, width: w, height: h };
}

export function NhiStage({ label, children, logo = true, bottom }: { label: string; children: ReactNode; logo?: boolean; bottom?: number }) {
  const [artboard] = useState<Artboard>(() => (bottom ? { ...NHI_ARTBOARD, bottom } : NHI_ARTBOARD));
  return (
    <V2Stage label={label} className="od-n" artboard={artboard}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo ? <img className="od-n-art" src={V2_LOGO} alt="offđây" style={at(156.4, 67.2, 126.4, 57.3)} draggable={false} /> : null}
      {children}
    </V2Stage>
  );
}

/** One of Nhi's vectors as a picture. */
export function Art({ name, style }: { name: string; style: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="od-n-art" src={NHI_ASSET(name)} alt="" style={style} draggable={false} />;
}

/** Hand-drawn button: the vector is the shape, the text sits on top. */
export function HandButton({
  art,
  x,
  y,
  w,
  h,
  label,
  children,
  onClick,
  disabled,
  testId,
  buttonRef,
  hit = 0,
  className = "",
}: {
  art: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Needed when the button has no text. */
  label?: string;
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
  /** Extra tap area on each side. */
  hit?: number;
  className?: string;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`od-n-btn ${className}`}
      style={{ ...at(x - hit, y - hit, w + hit * 2, h + hit * 2), padding: hit }}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={NHI_ASSET(art)} alt="" draggable={false} />
      {children ? <span>{children}</span> : null}
    </button>
  );
}

/** Content clipped to a hand-drawn frame, with the outline on top. */
export function HandFrame({ frame = FRAMES.photo, children, testId }: { frame?: ArtFrame; children: ReactNode; testId?: string }) {
  return (
    <div className="od-n-abs" style={at(frame.x, frame.y, frame.w, frame.h)} data-testid={testId}>
      <div className="od-n-clip" style={{ clipPath: `path("${frame.d}")` }}>
        {children}
      </div>
      <FrameOutline frame={frame} />
    </div>
  );
}

function FrameOutline({ frame }: { frame: ArtFrame }) {
  return (
    <svg className="od-n-outline" width={frame.w} height={frame.h} viewBox={`0 0 ${frame.w} ${frame.h}`} aria-hidden>
      <path d={frame.d} fill="none" stroke="#000" strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}

/** Text on a picture that turns into a field when tapped. The picture draws the text itself. */
export function TapText({
  value,
  placeholder,
  label,
  maxLength,
  style,
  fontSize,
  background,
  onEditing,
  onCommit,
}: {
  value: string;
  placeholder: string;
  label: string;
  maxLength: number;
  style: CSSProperties;
  fontSize: number;
  background: string;
  onEditing?: (editing: boolean) => void;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const editing = draft !== null;

  useEffect(() => {
    if (editing) inputRef.current?.focus({ preventScroll: true });
  }, [editing]);

  if (!editing) {
    return (
      <button
        type="button"
        className="od-n-taptext"
        style={style}
        aria-label={label}
        onClick={() => {
          setDraft(value);
          onEditing?.(true);
        }}
      />
    );
  }
  return (
    <input
      ref={inputRef}
      type="text"
      className="od-n-textinput"
      style={{ ...style, fontSize, background }}
      value={draft}
      placeholder={placeholder}
      maxLength={maxLength}
      aria-label={label}
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        onCommit(draft.trim());
        setDraft(null);
        onEditing?.(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}
