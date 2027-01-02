"use client";

import { useEffect, useRef, useState } from "react";
import { CONFETTI_PIECES } from "@/variants/op2/data/offday/confetti";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { V2_LOGO, V2Stage, box } from "./v2";

/** How long the OFF DAY motion intro plays before the visual story (ms). */
export const INTRO_MS = 2600;

/**
 * Motion intro (họp 4/12): the offday logo pops in on the white v2 ground, Thư's line
 * confetti bursts around it, then everything fades into the visual story. Tap to skip.
 */
export function IntroScreen({ onDone }: { onDone: () => void }) {
  const reduced = usePrefersReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const done = useRef(false);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    const total = reduced ? 900 : INTRO_MS;
    const out = window.setTimeout(() => setLeaving(true), total - 400);
    const end = window.setTimeout(finish, total);
    return () => {
      window.clearTimeout(out);
      window.clearTimeout(end);
    };
    // finish is stable for this mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  return (
    <V2Stage label="Off Day" className={`od-intro${leaving ? " leaving" : ""}${reduced ? " still" : ""}`}>
      <button type="button" className="od-intro-skip" aria-label="Bỏ qua phần mở đầu" onClick={finish} data-testid="od-intro" />
      {/* Same confetti box as the showcase (art 92,254 218×302); the logo sits in its middle. */}
      {CONFETTI_PIECES.map((piece, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          className="od-intro-bit"
          src={piece.src}
          alt=""
          draggable={false}
          style={{
            ...box(piece.b[0], piece.b[1], piece.b[2], piece.b[3]),
            ["--dx" as string]: `${(201 - (piece.b[0] + piece.b[2] / 2)) * 0.9}px`,
            ["--dy" as string]: `${(405 - (piece.b[1] + piece.b[3] / 2)) * 0.9}px`,
            animationDelay: `${520 + (i % 6) * 45}ms`,
          }}
        />
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="od-v2-logo od-intro-logo" src={V2_LOGO} alt="offday" style={box(94, 357, 213, 96)} draggable={false} />
    </V2Stage>
  );
}

/** The visual story: Midnight Zoo posters from the team's story set, one tap per page. */
export const STORY_PAGES: { src: string; label: string }[] = [
  { src: "/offday/story/01-outage.webp", label: "Đêm qua, cả sở thú mất điện. Sáng nay, các chuồng trống trơn." },
  { src: "/offday/story/02-lost.webp", label: "Trong bóng tối, 12 con thú lạc mất hình dáng của mình." },
  { src: "/offday/story/03-help.webp", label: "Chỉ cần ai đó vẽ lại, chúng sẽ nhận ra đường về." },
  { src: "/offday/story/04-guide.webp", label: "Bạn có 60 giây. Vẽ thật nhanh, thật dễ thương nhé!" },
];
export const STORY_SEEN_KEY = "taptap_op2_offday_story_v1";

export function storySeen(): boolean {
  try {
    return window.localStorage.getItem(STORY_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markStorySeen(seen = true) {
  try {
    if (seen) window.localStorage.setItem(STORY_SEEN_KEY, "1");
    else window.localStorage.removeItem(STORY_SEEN_KEY);
  } catch {
    /* private mode: the story shows again next time */
  }
}

export function StoryScreen({ onDone }: { onDone: () => void }) {
  const [page, setPage] = useState(0);
  const current = STORY_PAGES[page]!;
  const last = page >= STORY_PAGES.length - 1;
  const next = () => (last ? onDone() : setPage(page + 1));

  useEffect(() => {
    // Warm the next poster so the tap feels instant.
    const upcoming = STORY_PAGES[page + 1];
    if (upcoming) new Image().src = upcoming.src;
  }, [page]);

  return (
    <section className="od-story" aria-label="Câu chuyện Off Day" data-testid="od-story" data-page={page + 1}>
      <button type="button" className="od-story-stage" onClick={next} aria-label={current.label}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={current.src} src={current.src} alt={current.label} width={780} height={1386} draggable={false} />
      </button>
      {last ? null : (
        <button type="button" className="od-story-skip" onClick={onDone}>
          Bỏ qua
        </button>
      )}
    </section>
  );
}
