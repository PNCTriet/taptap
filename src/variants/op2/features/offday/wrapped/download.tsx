"use client";

import { useEffect, useRef, useState } from "react";
import { V2Bg, V2Dim, V2Icon, box } from "@/variants/op2/components/offday/v2";
import { wrappedCopy, type WrappedLocale } from "@/variants/op2/features/offday/wrapped/copy";
import {
  DURATION_S,
  EXPORT_HEIGHT,
  EXPORT_SCALE,
  EXPORT_WIDTH,
  FILE_STEM,
  STILL_T,
  canvasToBlob,
  loadExportAssets,
  paintExportFrame,
  pickRecorderMime,
  type ExportAssets,
  type WrappedKind,
} from "@/variants/op2/features/offday/wrapped/paint";
import type { LiveTrack } from "@/variants/op2/features/offday/wrapped/tour";
import type { OffdayState } from "@/variants/op2/lib/offday/state";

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

/** Share sheet where the phone has one for files; a plain download otherwise. */
async function saveFile(blob: Blob, filename: string, title: string) {
  try {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
  }
  downloadBlob(blob, filename);
}

function makeCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_WIDTH;
  canvas.height = EXPORT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.setTransform(EXPORT_SCALE, 0, 0, EXPORT_SCALE, 0, 0);
  return { canvas, ctx };
}

/**
 * "Định dạng tải xuống" (WIREFRAME v2 › Download map): title and the two
 * choices centred in Thư's card. Builds a JPEG or an 8 s video of the screen.
 */
export function DownloadDialog({
  kind,
  state,
  locale,
  name,
  live,
  onClose,
}: {
  kind: WrappedKind | null;
  state: OffdayState;
  live?: LiveTrack;
  locale: WrappedLocale;
  name: string;
  onClose: () => void;
}) {
  const copy = wrappedCopy(locale);
  const assetsRef = useRef<ExportAssets | null>(null);
  const [progress, setProgress] = useState<{ label: string; percent: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    assetsRef.current = null;
  }, [state, locale, live]);

  useEffect(() => {
    if (kind) videoRef.current?.focus({ preventScroll: true });
  }, [kind]);

  useEffect(() => {
    if (!error) return;
    const id = window.setTimeout(() => setError(null), 3200);
    return () => window.clearTimeout(id);
  }, [error]);

  async function assets() {
    assetsRef.current = assetsRef.current ?? (await loadExportAssets(state, live));
    return assetsRef.current;
  }

  async function exportImage(target: WrappedKind) {
    setProgress({ label: copy.imageTitle, percent: null });
    try {
      const loaded = await assets();
      const { canvas, ctx } = makeCanvas();
      if (!ctx) throw new Error("canvas");
      paintExportFrame(ctx, target, state, loaded, locale, STILL_T[target], name);
      const blob = await canvasToBlob(canvas);
      await saveFile(blob, `${FILE_STEM[target]}.jpg`, copy.shareTitle);
    } catch {
      setError(copy.exportError);
    } finally {
      setProgress(null);
    }
  }

  async function exportVideo(target: WrappedKind) {
    const { canvas, ctx } = makeCanvas();
    if (!ctx || typeof MediaRecorder === "undefined" || !canvas.captureStream) {
      setError(copy.noVideo);
      return;
    }
    setProgress({ label: copy.videoTitle, percent: 0 });
    try {
      const loaded = await assets();
      const picked = pickRecorderMime();
      const stream = canvas.captureStream(30);
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, picked.mime ? { mimeType: picked.mime, videoBitsPerSecond: 3_000_000 } : undefined);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      const duration = DURATION_S[target] * 1000;
      const blob = await new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: picked.mime || "video/webm" }));
        recorder.onerror = () => reject(new Error("recorder"));
        recorder.start(100);
        const started = performance.now();
        const tick = () => {
          const elapsed = performance.now() - started;
          paintExportFrame(ctx, target, state, loaded, locale, elapsed / 1000, name);
          setProgress({ label: copy.videoTitle, percent: Math.min(100, Math.round((elapsed / duration) * 100)) });
          if (elapsed >= duration) {
            try {
              recorder.stop();
            } catch {
              // stop() can throw if the recorder already ended.
            }
            stream.getTracks().forEach((track) => track.stop());
          } else window.setTimeout(tick, 1000 / 30);
        };
        tick();
      });
      if (blob.size < 100) throw new Error("empty");
      await saveFile(blob, `${FILE_STEM[target]}.${picked.ext}`, copy.shareTitle);
    } catch {
      setError(copy.noVideo);
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      {kind ? (
        <>
          <V2Dim onClick={onClose} label={copy.close} />
          <div className="od-v2-card od-v2-dl" style={{ zIndex: 61 }} role="dialog" aria-modal="true" aria-labelledby="od-dl-title">
            <V2Bg name="dl_card.svg" />
            <p id="od-dl-title" style={{ top: 22 }}>{copy.dlTitle}</p>
            <button
              ref={videoRef}
              type="button"
              className="opt"
              style={{ left: 47 }}
              onClick={() => {
                onClose();
                void exportVideo(kind);
              }}
            >
              <V2Icon name="ic_video.svg" size={48} />
              <b>{copy.dlVideo}</b>
            </button>
            <button
              type="button"
              className="opt"
              style={{ left: 170 }}
              data-testid="wrapped-download-photo"
              onClick={() => {
                onClose();
                void exportImage(kind);
              }}
            >
              <V2Icon name="ic_photo.svg" size={48} />
              <b>{copy.dlPhoto}</b>
            </button>
          </div>
        </>
      ) : null}
      {progress ? (
        <>
          <V2Dim />
          <div className="od-v2-abs od-v2-progress" role="status">
            {progress.label}
            {progress.percent !== null ? (
              <span>
                <i style={{ width: `${progress.percent}%` }} />
              </span>
            ) : null}
          </div>
        </>
      ) : null}
      {error ? (
        <p className="od-v2-abs od-v2-toast" role="alert" style={box(21, 700, 363)}>
          {error}
        </p>
      ) : null}
    </>
  );
}
