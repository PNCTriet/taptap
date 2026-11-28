"use client";

import { useEffect, type ReactNode } from "react";
import { useExplorer } from "@/context/explorer-context";

export function WrappedShell({ children }: { children: ReactNode }) {
  return (
    <div className="od-phone">
      <section className="od-screen">{children}</section>
    </div>
  );
}

export function WrappedTop() {
  const { locale, setLocale } = useExplorer();
  useEffect(() => {
    document.documentElement.lang = locale === "vi" ? "vi" : "en";
  }, [locale]);

  return (
    <div className="od-topbar">
      <p className="od-h2" style={{ fontSize: 17 }}>
        Off Day
      </p>
      <div className="od-locale" role="group" aria-label={locale === "vi" ? "Ngôn ngữ" : "Language"}>
        {(["en", "vi"] as const).map((code) => (
          <button key={code} type="button" aria-pressed={locale === code} onClick={() => setLocale(code)}>
            {code.toUpperCase()}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ScreenHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="mb-2 text-center">
      <h1 className="od-h2">{title}</h1>
      <p className="od-sub">{subtitle}</p>
    </header>
  );
}

export function PillButton({
  children,
  onClick,
  accent = false,
  disabled = false,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  accent?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`od-btn block${accent ? " accent" : ""}`}>
      {children}
    </button>
  );
}

export function StatPill({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl border-[1.5px] border-[#111] bg-white px-1.5 py-2 text-center">
      <div className="font-[family-name:var(--od-display)] text-[17px] font-bold leading-tight tabular-nums">{value}</div>
      <div className="mt-0.5 text-[10px] font-semibold text-[#555]">{label}</div>
    </div>
  );
}
