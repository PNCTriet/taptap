"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { OFFDAY_LOGO, stickerSrc } from "@/data/offday/stickers";
import type { LocalizedText } from "@/types/domain";

export type Lang = "en" | "vi";
export type T = (text: LocalizedText) => string;

export function OdLogo({ className = "" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`od-ink-logo ${className}`} src={OFFDAY_LOGO} alt="offday" draggable={false} />
  );
}

export function OdSticker({
  id,
  size = 72,
  rotate = 0,
  className = "",
  locked = false,
}: {
  id: string;
  size?: number;
  rotate?: number;
  className?: string;
  locked?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={`od-ink-sticker${locked ? " is-locked" : ""} ${className}`}
      src={stickerSrc(id)}
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size, transform: `rotate(${rotate}deg)` }}
    />
  );
}

export function OdLang({ lang, onLang }: { lang: Lang; onLang: (lang: Lang) => void }) {
  return (
    <button
      type="button"
      className="od-ink-lang"
      data-testid="od-lang"
      aria-label={lang === "en" ? "Tiếng Việt" : "English"}
      onClick={() => onLang(lang === "en" ? "vi" : "en")}
    >
      {lang === "en" ? "VI" : "EN"}
    </button>
  );
}

export function OdPill({
  children,
  yellow,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { yellow?: boolean }) {
  return (
    <button type="button" className={`od-ink-pill${yellow ? " is-yellow" : ""} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function OdScreen({
  children,
  label,
  className = "",
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <section className={`od-ink ${className}`} aria-label={label}>
      {children}
    </section>
  );
}
