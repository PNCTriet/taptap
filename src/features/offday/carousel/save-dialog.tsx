"use client";

import { useEffect, useRef, useState } from "react";
import { OdPill } from "@/components/offday/ink";
import { canMakeClips, makeClip, makeStill, shareFiles, type FramePainter } from "@/features/offday/carousel/export";
import { SLIDE_H, SLIDE_W } from "@/features/offday/carousel/plan";

export type SaveJob = { stem: string; paints: FramePainter[]; /** For a clip that is not a 4:5 loop. `still` is the second used as the photo. */ story?: { w: number; h: number; seconds: number; still: number } };

const COPY = {
  vi: {
    title: (n: number) => (n > 1 ? `Lưu ${n} slide để đăng IG` : "Lưu để đăng IG"),
    story: "Lưu khoảnh khắc lật để đăng Story, Reels, TikTok",
    clips: (n: number) => (n > 1 ? `${n} clip chuyển động` : "Clip chuyển động"),
    stills: (n: number) => (n > 1 ? `${n} ảnh` : "Ảnh"),
    making: "Đang làm, chờ xíu nha…",
    ready: "Xong rồi!",
    tip: "Trong Instagram, chọn các slide theo đúng thứ tự 1, 2, 3…",
    share: "Lưu / Chia sẻ",
    saved: "Đã lưu về máy.",
    close: "Đóng",
    noClip: "Trình duyệt này chưa làm được clip. Bạn lưu ảnh nha.",
    failed: "Chưa làm được file. Bạn thử lại nha.",
  },
  en: {
    title: (n: number) => (n > 1 ? `Save ${n} slides for Instagram` : "Save for Instagram"),
    story: "Save the reveal for Story, Reels, TikTok",
    clips: (n: number) => (n > 1 ? `${n} moving clips` : "Moving clip"),
    stills: (n: number) => (n > 1 ? `${n} photos` : "Photo"),
    making: "Making them, one moment…",
    ready: "Ready!",
    tip: "In Instagram, pick the slides in order: 1, 2, 3…",
    share: "Save / Share",
    saved: "Saved to this device.",
    close: "Close",
    noClip: "This browser can't make clips. Save the photos instead.",
    failed: "Could not make the files. Please try again.",
  },
} as const;

/** Pick a format, build the files, then share. Sharing is its own tap because phones only allow it right after one. */
export function SaveDialog({
  job,
  locale,
  onClose,
  onDone,
}: {
  job: SaveJob;
  locale: "en" | "vi";
  onClose: () => void;
  onDone?: (ok: boolean, kind: "photo" | "video") => void;
}) {
  const copy = COPY[locale];
  const n = job.paints.length;
  const [width, height] = job.story ? [job.story.w, job.story.h] : [SLIDE_W, SLIDE_H];
  const [percent, setPercent] = useState<number | null>(null);
  const [files, setFiles] = useState<File[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [clipsOk, setClipsOk] = useState(true);
  const kindRef = useRef<"photo" | "video">("video");
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    void canMakeClips(width, height).then((ok) => {
      if (aliveRef.current) setClipsOk(ok);
    });
    return () => {
      aliveRef.current = false;
    };
  }, [width, height]);

  const make = async (kind: "photo" | "video") => {
    kindRef.current = kind;
    setNote(null);
    setPercent(0);
    try {
      const made: File[] = [];
      for (const [i, paint] of job.paints.entries()) {
        const step = (u: number) => aliveRef.current && setPercent(Math.round(((i + u) / n) * 100));
        const blob = kind === "video" ? await makeClip(width, height, paint, step, job.story?.seconds) : await makeStill(width, height, paint, job.story?.still);
        if (!aliveRef.current) return;
        step(1);
        const name = `${job.stem}${n > 1 ? `-${i + 1}` : ""}.${kind === "video" ? "mp4" : "jpg"}`;
        made.push(new File([blob], name, { type: blob.type }));
      }
      setFiles(made);
    } catch {
      onDone?.(false, kind);
      if (aliveRef.current) setNote(copy.failed);
    } finally {
      if (aliveRef.current) setPercent(null);
    }
  };

  const share = async () => {
    if (!files) return;
    const result = await shareFiles(files, "Off Day");
    if (result === "cancelled") return;
    onDone?.(true, kindRef.current);
    if (aliveRef.current && result === "saved") setNote(copy.saved);
  };

  return (
    <>
      <div className="od-save-shade" onClick={percent === null ? onClose : undefined} aria-hidden />
      <div className="od-ink-dl od-save" role="dialog" aria-modal="true" aria-labelledby="od-save-title" data-testid="od-save">
        <p id="od-save-title">{files ? copy.ready : percent !== null ? copy.making : job.story ? copy.story : copy.title(n)}</p>
        {percent !== null ? (
          <div className="od-save-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ width: `${percent}%` }} />
          </div>
        ) : files ? (
          <>
            {n > 1 ? <p className="od-save-tip">{copy.tip}</p> : null}
            <OdPill className="is-ink" onClick={() => void share()} data-testid="od-save-share">
              {copy.share}
            </OdPill>
          </>
        ) : (
          <div className="od-ink-dl-opts">
            <button type="button" disabled={!clipsOk} onClick={() => void make("video")} data-testid="od-save-clips">
              {copy.clips(n)}
            </button>
            <button type="button" onClick={() => void make("photo")} data-testid="od-save-stills">
              {copy.stills(n)}
            </button>
          </div>
        )}
        {!clipsOk && !files ? <p className="od-save-tip">{copy.noClip}</p> : null}
        {note ? (
          <p className="od-save-tip" role="status">
            {note}
          </p>
        ) : null}
        {percent === null ? (
          <button type="button" className="od-save-close" onClick={onClose}>
            {copy.close}
          </button>
        ) : null}
      </div>
    </>
  );
}
