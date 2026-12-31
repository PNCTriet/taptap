"use client";

import { useState } from "react";
import { getSpot } from "@/data/offday/animals";
import { OWN_MAX } from "@/lib/offday/wrap-notes";
import type { CaptionChoice } from "@/lib/offday/wrap-words";
import { OdPill, type Lang } from "./ink";

const COPY = {
  vi: { title: "Chữ trên ảnh", any: "Câu chung", own: "Tự viết", field: "Câu của bạn", hint: "viết gì đó...", done: "Xong" },
  en: { title: "Words on the photo", any: "Any stop", own: "Write it", field: "Your words", hint: "write something...", done: "Done" },
} as const;

type Tab = "stop" | "any" | "own";

/** The words under one photo: a line for this stop, a line for any stop, or the visitor's own. Shown at once, never a required step. */
export function CaptionPicker({
  stop,
  choices,
  picked,
  own,
  lang,
  onPick,
  onOwn,
  onClose,
}: {
  stop: string;
  choices: { stop: CaptionChoice[]; any: CaptionChoice[] };
  picked: string | null;
  /** The visitor's own words when they are on the photo now. */
  own: string | null;
  lang: Lang;
  onPick: (id: string) => void;
  onOwn: (typed: string) => void;
  onClose: () => void;
}) {
  const copy = COPY[lang];
  const [tab, setTab] = useState<Tab>(own ? "own" : "stop");
  const [draft, setDraft] = useState(own ?? "");
  const tabs: [Tab, string][] = [
    ["stop", getSpot(stop)?.short[lang] ?? stop],
    ["any", copy.any],
    ["own", copy.own],
  ];
  const open = (next: Tab) => {
    setTab(next);
    // Coming back to an unfinished line puts it on the photo again.
    if (next === "own" && draft.trim()) onOwn(draft);
  };
  return (
    <div className="od-words" role="group" aria-label={copy.title} data-testid="od-words">
      <div className="od-words-tabs">
        {tabs.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => open(id)} data-testid={`od-words-${id}`}>
            {name}
          </button>
        ))}
      </div>
      {tab === "own" ? (
        <div className="od-words-own">
          <textarea
            rows={2}
            maxLength={OWN_MAX}
            value={draft}
            placeholder={copy.hint}
            aria-label={copy.field}
            onChange={(event) => {
              setDraft(event.target.value);
              onOwn(event.target.value);
            }}
          />
          <small>
            {draft.length}/{OWN_MAX}
          </small>
        </div>
      ) : (
        <div className="od-words-list" key={tab}>
          {choices[tab].map((line) => (
            <button key={line.id} type="button" aria-pressed={!own && picked === line.id} onClick={() => onPick(line.id)}>
              {line.text}
            </button>
          ))}
        </div>
      )}
      <OdPill className="is-ink" onClick={onClose} data-testid="od-words-done">
        {copy.done}
      </OdPill>
    </div>
  );
}
