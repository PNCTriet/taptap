"use client";

import { useEffect } from "react";
import { useExplorer } from "@/context/explorer-context";

export function LocalePill() {
  const { locale, setLocale } = useExplorer();
  useEffect(() => {
    document.documentElement.lang = locale === "vi" ? "vi" : "en";
  }, [locale]);
  return (
    <div className="od-locale" role="group" aria-label={locale === "vi" ? "Ngôn ngữ" : "Language"}>
      {(["en", "vi"] as const).map((code) => (
        <button key={code} type="button" aria-pressed={locale === code} onClick={() => setLocale(code)}>
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function Wordmark() {
  return (
    <p className="od-wordmark">
      offday
      <svg viewBox="0 0 120 14" aria-hidden>
        <path d="M6 8c16-7 26 6 44 0s30-7 48 1 16 5 18-1" />
      </svg>
    </p>
  );
}
