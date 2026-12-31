"use client";

import { useState } from "react";
import { OdPill } from "@/components/offday/ink";

const COPY = {
  vi: { title: "Sửa câu này", swap: "Đổi câu khác", save: "Xong", close: "Đóng", field: "Câu của bạn" },
  en: { title: "Edit these words", swap: "Another line", save: "Done", close: "Close", field: "Your words" },
} as const;

/** Changing one line of the wrap: write it yourself, or ask for another one. Never a required step. */
export function LineSheet({
  text,
  locale,
  onSwap,
  onSave,
  onClose,
}: {
  text: string[];
  locale: "en" | "vi";
  onSwap: () => void;
  onSave: (text: string[]) => void;
  onClose: () => void;
}) {
  const copy = COPY[locale];
  const [draft, setDraft] = useState(text.length ? text : [""]);
  return (
    <>
      <div className="od-save-shade" onClick={onClose} aria-hidden />
      <form
        className="od-ink-dl od-line"
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        data-testid="wrap-line-sheet"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(draft.map((part) => part.trim()));
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <button type="button" className="od-cam-close" aria-label={copy.close} onClick={onClose}>
          ×
        </button>
        <p>{copy.title}</p>
        {draft.map((part, i) => (
          <textarea
            key={i}
            rows={2}
            maxLength={90}
            value={part}
            aria-label={draft.length > 1 ? `${copy.field} ${i + 1}` : copy.field}
            onChange={(event) => setDraft(draft.map((old, n) => (n === i ? event.target.value : old)))}
          />
        ))}
        <div className="od-line-bar">
          <OdPill onClick={onSwap} data-testid="wrap-line-swap">
            {copy.swap}
          </OdPill>
          <OdPill type="submit" className="is-ink">
            {copy.save}
          </OdPill>
        </div>
      </form>
    </>
  );
}
