"use client";

import { useEffect, useRef, useState } from "react";
import { OWN_MAX } from "@/lib/offday/wrap-notes";
import type { Lang } from "./ink";

const COPY = {
  vi: { field: "Chữ trên ảnh", hint: "viết gì đó..." },
  en: { field: "Words on the photo", hint: "write something..." },
} as const;

/** Writing straight on the white foot of the print, in the same hand. Nothing written brings the random line back. */
export function OwnWords({ text, lang, onType }: { text: string; lang: Lang; onType: (typed: string) => void }) {
  const copy = COPY[lang];
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(text);
  useEffect(() => {
    const box = ref.current;
    box?.focus({ preventScroll: true });
    box?.select();
  }, []);
  // The drawing shrinks long words to fit the foot, so the text box does too.
  const rows = draft.split("\n");
  const longest = Math.max(...rows.map((row) => row.length));
  const wide = rows.length > 1 ? longest : longest > 15 ? longest / 2 + 3 : longest;
  return (
    <textarea
      ref={ref}
      className="od-print-write"
      rows={2}
      maxLength={OWN_MAX}
      value={draft}
      placeholder={copy.hint}
      aria-label={copy.field}
      style={{ fontSize: `${(11.6 * Math.min(1, 15 / wide)).toFixed(2)}cqw` }}
      onChange={(event) => {
        setDraft(event.target.value);
        onType(event.target.value);
      }}
      data-testid="od-print-write"
    />
  );
}
