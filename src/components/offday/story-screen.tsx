"use client";

import { useEffect, useRef } from "react";
import { STORY_PAGES, type StoryId } from "@/lib/offday/story";
import { LocalePill } from "./chrome";

interface StoryScreenProps {
  id: StoryId;
  copy: string;
  detail?: string | null;
  button: string;
  onNext: () => void;
}

/** Full story poster, with the live EN/VI sentence and button covering the lettering baked into the art. */
export function StoryScreen({ id, copy, detail, button, onNext }: StoryScreenProps) {
  const page = STORY_PAGES[id];
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, [id]);

  return (
    <section className="od-screen od-story" aria-labelledby="od-story-copy">
      <div className="od-story-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={page.src} alt="" width={780} height={1386} />
        <div className="od-story-locale">
          <LocalePill />
        </div>
        <div className="od-story-card">
          <h1 id="od-story-copy" className="od-story-copy">{copy}</h1>
          {detail ? <p className="od-story-detail">{detail}</p> : null}
        </div>
        <button ref={nextRef} type="button" className="od-story-go" onClick={onNext}>
          {button}
        </button>
      </div>
    </section>
  );
}
