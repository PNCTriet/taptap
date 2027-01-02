"use client";

import { useCallback, useEffect, useState } from "react";
import type { Lang } from "./ink";

const KEY = "taptap_offday_lang_v1";

/** English until the visitor picks another language; the pick then holds from the map to the wrap and back. */
export function useLang(): [Lang, (lang: Lang) => void] {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    try {
      if (window.localStorage.getItem(KEY) === "vi") setLang("vi");
    } catch {
      /* storage blocked */
    }
  }, []);
  const pick = useCallback((next: Lang) => {
    setLang(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      /* storage blocked: the pick lasts until the page closes */
    }
  }, []);
  return [lang, pick];
}

/** Whether a language was ever picked on this phone. */
export function hasLang(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}
