"use client";

import { useEffect, useRef, useState } from "react";
import { wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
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
} from "@/features/offday/wrapped/paint";
import type { LiveTrack } from "@/features/offday/wrapped/tour";
import type { OffdayState } from "@/lib/offday/state";
import { pilotLog } from "@/lib/offday/pilot-track";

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
      pilotLog("wrap_download", { step: "wrap", payload: { ok: true, kind: "photo" } });
    } catch {
      setError(copy.exportError);
      pilotLog("wrap_download", { step: "wrap", payload: { ok: false, kind: "photo" } });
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
      pilotLog("wrap_download", { step: "wrap", payload: { ok: true, kind: "video" } });
    } catch {
      setError(copy.noVideo);
      pilotLog("wrap_download", { step: "wrap", payload: { ok: false, kind: "video" } });
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      {kind ? (
        <div className="od-ink-dl" role="dialog" aria-modal="true" aria-labelledby="od-dl-title">
          <p id="od-dl-title">{copy.dlTitle}</p>
          <div className="od-ink-dl-opts">
            <button
              ref={videoRef}
              type="button"
              onClick={() => {
                onClose();
                void exportVideo(kind);
              }}
            >
              {copy.dlVideo}
            </button>
            <button
              type="button"
              data-testid="wrapped-download-photo"
              onClick={() => {
                onClose();
                void exportImage(kind);
              }}
            >
              {copy.dlPhoto}
            </button>
          </div>
          <button type="button" className="od-ink-pill" onClick={onClose}>
            {copy.close}
          </button>
        </div>
      ) : null}
      {progress ? (
        <div className="od-ink-dl" role="status">
          {progress.label}
          {progress.percent !== null ? <span>{progress.percent}%</span> : null}
        </div>
      ) : null}
      {error ? (
        <p className="od-login-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
