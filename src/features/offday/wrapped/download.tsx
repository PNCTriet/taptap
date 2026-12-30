"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DURATION_S,
  FILE_STEM,
  IMAGE_WIDTH,
  STILL_T,
  VIDEO_WIDTH,
  canvasToBlob,
  makePage,
  paintPage,
  pickRecorderMime,
  type ExportAssets,
  type WrappedKind,
} from "@/features/offday/wrapped/paint";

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
async function saveFile(blob: Blob, filename: string) {
  try {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "offđây" });
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
  }
  downloadBlob(blob, filename);
}

async function recordVideo(kind: WrappedKind, assets: ExportAssets, name: string, onPercent: (percent: number) => void) {
  const { canvas, ctx, scale } = makePage(VIDEO_WIDTH);
  if (!ctx || typeof MediaRecorder === "undefined" || !canvas.captureStream) throw new Error("recorder");
  paintPage(ctx, scale, kind, assets, 0, name);
  const picked = pickRecorderMime();
  const stream = canvas.captureStream(30);
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, picked.mime ? { mimeType: picked.mime, videoBitsPerSecond: 4_000_000 } : undefined);
  } catch {
    recorder = new MediaRecorder(stream);
  }
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  const duration = DURATION_S[kind] * 1000;
  const blob = await new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: picked.mime || "video/webm" }));
    recorder.onerror = () => reject(new Error("recorder"));
    recorder.start(100);
    const started = performance.now();
    const tick = () => {
      const elapsed = performance.now() - started;
      paintPage(ctx, scale, kind, assets, elapsed / 1000, name);
      onPercent(Math.min(100, Math.round((elapsed / duration) * 100)));
      if (elapsed < duration) {
        window.setTimeout(tick, 1000 / 30);
        return;
      }
      try {
        recorder.stop();
      } catch {
        // stop() can throw if the recorder already ended.
      }
      stream.getTracks().forEach((track) => track.stop());
    };
    tick();
  });
  if (blob.size < 100) throw new Error("empty");
  return { blob, ext: picked.ext };
}

/** The PNG and MP4 buttons under each recap card. */
export function useRecapExport(assets: ExportAssets | null, name: string) {
  /** null = idle; percent is null for the still image. */
  const [progress, setProgress] = useState<{ label: string; percent: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!error) return;
    const id = window.setTimeout(() => setError(null), 3200);
    return () => window.clearTimeout(id);
  }, [error]);

  const savePng = useCallback(
    async (kind: WrappedKind) => {
      if (!assets) return;
      setProgress({ label: "Đang tạo ảnh…", percent: null });
      try {
        const { canvas, ctx, scale } = makePage(IMAGE_WIDTH);
        if (!ctx) throw new Error("canvas");
        paintPage(ctx, scale, kind, assets, STILL_T, name);
        await saveFile(await canvasToBlob(canvas, "image/png"), `${FILE_STEM[kind]}.png`);
      } catch {
        setError("Chưa tạo được ảnh, bạn thử lại nhé.");
      } finally {
        setProgress(null);
      }
    },
    [assets, name]
  );

  const saveMp4 = useCallback(
    async (kind: WrappedKind) => {
      if (!assets) return;
      setProgress({ label: "Đang quay video…", percent: 0 });
      try {
        const { blob, ext } = await recordVideo(kind, assets, name, (percent) => setProgress({ label: "Đang quay video…", percent }));
        await saveFile(blob, `${FILE_STEM[kind]}.${ext}`);
      } catch {
        setError("Máy này chưa quay được video, bạn tải PNG nhé.");
      } finally {
        setProgress(null);
      }
    },
    [assets, name]
  );

  return { progress, error, savePng, saveMp4 };
}
