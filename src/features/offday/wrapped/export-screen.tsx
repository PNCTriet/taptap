"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { OffdayState } from "@/lib/offday/state";
import { PillButton, ScreenHeading } from "@/features/offday/wrapped/chrome";
import { recordingLabel, wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import {
  EXPORT_HEIGHT,
  EXPORT_WIDTH,
  canvasToPng,
  loadExportAssets,
  paintExportFrame,
  pickRecorderMime,
  type ExportAssets,
  type WrappedLayout,
} from "@/features/offday/wrapped/paint";

type MediaKind = "image" | "video";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    link.remove();
  }, 1500);
}

function canShareFile(file: File): boolean {
  try {
    return Boolean(navigator.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}

export function ExportScreen({
  state,
  locale,
}: {
  state: OffdayState;
  locale: WrappedLocale;
}) {
  const copy = wrappedCopy(locale);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const assetsRef = useRef<ExportAssets | null>(null);
  const [layout, setLayout] = useState<WrappedLayout>("grid");
  const [media, setMedia] = useState<MediaKind>("image");
  const [hint, setHint] = useState(copy.preparing);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [shareReady, setShareReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pngRef = useRef<Blob | null>(null);
  const videoRef = useRef<Blob | null>(null);
  const pngName = layout === "map" ? "off-day-wrapped-map.png" : "off-day-wrapped-grid.png";

  useEffect(() => {
    const probe = new File(["x"], "t.png", { type: "image/png" });
    setShareReady(canShareFile(probe));
  }, []);

  const paintStill = useCallback(
    async (nextLayout: WrappedLayout) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      setHint(copy.preparing);
      const assets = assetsRef.current ?? (await loadExportAssets(state));
      assetsRef.current = assets;
      canvas.width = EXPORT_WIDTH;
      canvas.height = EXPORT_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      paintExportFrame(ctx, EXPORT_WIDTH, EXPORT_HEIGHT, state, assets, nextLayout, locale, 1);
      const blob = await canvasToPng(canvas);
      pngRef.current = blob;
      return blob;
    },
    [copy.preparing, locale, state]
  );

  useEffect(() => {
    let cancelled = false;
    const previous = previewUrl;
    if (media !== "image") return;
    setError(null);
    void paintStill(layout)
      .then((blob) => {
        if (cancelled || !blob) return;
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        setHint(layout === "map" ? copy.previewMap : copy.previewGrid);
      })
      .catch(() => {
        if (!cancelled) setHint(copy.previewError);
      });
    return () => {
      cancelled = true;
      if (previous) URL.revokeObjectURL(previous);
    };
    // previewUrl is revoked on the next change; including it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, media, paintStill, copy.previewGrid, copy.previewMap, copy.previewError]);

  async function recordVideo(isCancelled: () => boolean = () => false) {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === "undefined" || !canvas.captureStream) {
      setError(copy.noVideo);
      return null;
    }
    const assets = assetsRef.current ?? (await loadExportAssets(state));
    assetsRef.current = assets;
    canvas.width = EXPORT_WIDTH;
    canvas.height = EXPORT_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const picked = pickRecorderMime();
    const stream = canvas.captureStream(30);
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(
        stream,
        picked.mime
          ? { mimeType: picked.mime, videoBitsPerSecond: 2_500_000 }
          : { videoBitsPerSecond: 2_500_000 }
      );
    } catch {
      recorder = new MediaRecorder(stream);
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    const duration = 8500;
    setVideoProgress(0);
    setHint(copy.videoPrep);
    return new Promise<Blob>((resolve, reject) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          // stop() can throw if the recorder already ended.
        }
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.onstop = () => {
        setVideoProgress(null);
        const blob = new Blob(chunks, { type: picked.mime || "video/webm" });
        videoRef.current = blob;
        resolve(blob);
      };
      recorder.onerror = () => {
        setVideoProgress(null);
        reject(new Error("recorder"));
      };
      recorder.start(100);
      const started = performance.now();
      const tick = () => {
        if (settled || isCancelled()) {
          finish();
          return;
        }
        const elapsed = performance.now() - started;
        const portion = Math.min(1, elapsed / duration);
        paintExportFrame(ctx, EXPORT_WIDTH, EXPORT_HEIGHT, state, assets, layout, locale, portion);
        const percent = Math.min(100, Math.round(portion * 100));
        setVideoProgress(percent);
        setHint(recordingLabel(locale, percent, layout === "map"));
        if (elapsed >= duration) finish();
        else window.setTimeout(tick, 1000 / 30);
      };
      window.setTimeout(finish, 10000);
      tick();
    });
  }

  useEffect(() => {
    if (media !== "video") return;
    let cancelled = false;
    setBusy(true);
    setError(null);
    void recordVideo(() => cancelled)
      .then((blob) => {
        if (cancelled || !blob) return;
        setVideoUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return URL.createObjectURL(blob);
        });
        setHint(copy.previewVideo);
      })
      .catch(() => {
        if (!cancelled) {
          setError(copy.noVideo);
          setHint(copy.previewError);
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
    // recordVideo closes over the latest layout; re-run when the choice changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media, layout]);

  async function onDownload() {
    setError(null);
    try {
      if (media === "image") {
        const blob = pngRef.current ?? (await paintStill(layout));
        if (blob) downloadBlob(blob, pngName);
        return;
      }
      const blob = videoRef.current ?? (await recordVideo());
      if (!blob) return;
      const ext = blob.type.includes("mp4") ? "mp4" : "webm";
      downloadBlob(blob, `off-day-wrapped-${layout}.${ext}`);
    } catch {
      setError(copy.previewError);
    }
  }

  async function onShare() {
    setError(null);
    try {
      const image = media === "image";
      const blob = image ? pngRef.current ?? (await paintStill(layout)) : videoRef.current ?? (await recordVideo());
      if (!blob) return;
      const ext = image ? "png" : blob.type.includes("mp4") ? "mp4" : "webm";
      const name = image ? pngName : `off-day-wrapped-${layout}.${ext}`;
      const file = new File([blob], name, { type: blob.type || (image ? "image/png" : "video/webm") });
      if (navigator.share && canShareFile(file)) {
        await navigator.share({ files: [file], title: copy.experience });
        return;
      }
      downloadBlob(blob, name);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setError(copy.shareFail);
      const blob = media === "image" ? pngRef.current : videoRef.current;
      if (blob) downloadBlob(blob, media === "image" ? pngName : "off-day-wrapped.webm");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="wrapped-export">
      <ScreenHeading title={copy.exportTitle} subtitle={copy.exportSub} />
      <div className="mb-1.5 grid grid-cols-2 gap-2" role="group" aria-label={copy.exportTitle}>
        <Segment active={layout === "grid"} onClick={() => setLayout("grid")}>
          {copy.layoutGrid}
        </Segment>
        <Segment active={layout === "map"} onClick={() => setLayout("map")}>
          {copy.layoutMap}
        </Segment>
      </div>
      <div className="mb-2 grid grid-cols-2 gap-2">
        <Segment active={media === "image"} onClick={() => setMedia("image")}>
          {copy.mediaImage}
        </Segment>
        <Segment active={media === "video"} onClick={() => setMedia("video")}>
          {copy.mediaVideo}
        </Segment>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center overflow-hidden rounded-2xl border-[1.5px] border-[#111] bg-[#fafafa]">
        {media === "image" && previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt={hint} className="max-h-full max-w-full object-contain" data-testid="wrapped-preview" />
        ) : null}
        {media === "video" && videoUrl ? (
          <video src={videoUrl} className="max-h-full max-w-full" controls playsInline />
        ) : null}
      </div>
      <p className="py-1.5 text-center text-[12px] text-[#555]" aria-live="polite">
        {error ?? hint}
      </p>
      <div className="flex flex-col gap-2">
        <PillButton accent onClick={() => void onDownload()} disabled={busy}>
          {copy.download}
        </PillButton>
        {shareReady ? (
          <PillButton onClick={() => void onShare()} disabled={busy}>
            {copy.share}
          </PillButton>
        ) : null}
        <Link href="/offday?step=map" className="od-btn block">
          {copy.back}
        </Link>
      </div>
      <canvas ref={canvasRef} className="pointer-events-none absolute h-px w-px opacity-0" aria-hidden="true" />
      {videoProgress !== null ? (
        <div className="absolute inset-0 z-10 flex items-end bg-black/35 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="w-full rounded-2xl border-[1.5px] border-[#111] bg-white p-4">
            <h2 className="font-gouache text-[20px] font-bold">{copy.videoTitle}</h2>
            <p className="mt-1 text-[14px] text-[#555]">{hint}</p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full border-[1.5px] border-[#111]">
              <div className="h-full bg-[#111]" style={{ width: `${videoProgress}%` }} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Segment({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-11 items-center justify-center rounded-full border-[1.5px] border-[#111] px-3 text-[15px] font-bold ${
        active ? "bg-[#fff3a6]" : "bg-white"
      }`}
    >
      {children}
    </button>
  );
}
