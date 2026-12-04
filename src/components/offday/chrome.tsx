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
