"use client";

import { useEffect, useRef, useState } from "react";
import type { LocalizedText } from "@/types/domain";
import { renderPoseShot, renderTrendCollage, type PhotoMode } from "@/lib/offday/collage";
import { compressPhotoBlob } from "@/lib/offday/drawing";
import { downloadDataUrl, shareImage } from "@/lib/offday/share-image";
import { PoseOverlay, ViewfinderMarks } from "./pose-frames";
import { V2Icon } from "./v2";

export interface PhotoShot {
  mode: PhotoMode;
  dataUrl: string;
}

interface PhotoStudioProps {
  animalId: string;
  animalName: LocalizedText;
  onCancel: () => void;
  onConfirm: (shot: PhotoShot) => void;
}

const COPY = {
  en: {
    title: "Take a photo",
    pose: "Pose frame",
    collage: "Trend collage",
    poseHint: "Stand inside the lines and copy the pose.",
    collageHint: "One photo. It comes back as a printed collage.",
    library: "Library",
    cancel: "Cancel",
    retake: "Retake",
    use: "Use this photo",
    save: "Save",
    share: "Share",
    saved: "Saved to this device.",
    shared: "Share sheet opened.",
    developing: "Developing…",
    camOff: "Camera is off. Pick a photo from your library.",
    camWait: "Starting camera…",
    flip: "Flip camera",
    shutter: "Take photo",
    close: "Close",
    dialog: "Take a photo",
  },
  vi: {
    title: "Chụp ảnh",
    pose: "Khung tạo dáng",
    collage: "Collage trend",
    poseHint: "Đứng vào nét vẽ và bắt chước tư thế.",
    collageHint: "Một tấm ảnh. App in lại thành collage.",
    library: "Thư viện",
    cancel: "Hủy",
    retake: "Chụp lại",
    use: "Dùng ảnh này",
    save: "Lưu",
    share: "Chia sẻ",
    saved: "Đã lưu trên máy.",
    shared: "Đã mở bảng chia sẻ.",
    developing: "Đang tráng ảnh…",
    camOff: "Chưa mở được camera. Chọn ảnh trong thư viện.",
    camWait: "Đang bật camera…",
    flip: "Đổi camera",
    shutter: "Chụp ảnh",
    close: "Đóng",
    dialog: "Chụp ảnh",
  },
} as const;

type Lang = keyof typeof COPY;

export function PhotoStudio({ animalId, animalName, onCancel, onConfirm }: PhotoStudioProps) {
  const [lang, setLang] = useState<Lang>("en");
  const [mode, setMode] = useState<PhotoMode>("pose");
  const [step, setStep] = useState<"capture" | "result">("capture");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [photoSrc, setPhotoSrc] = useState("");
  const [resultSrc, setResultSrc] = useState("");
  const [camError, setCamError] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const copy = COPY[lang];
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step !== "capture") return;
    let active = true;
    setCamError(false);
    setCamReady(false);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCamError(true);
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: facing } }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setCamReady(true);
      })
      .catch(() => {
        if (active) setCamError(true);
      });
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [step, facing]);

  const develop = async (src: string, nextMode: PhotoMode) => {
    setBusy(true);
    setNote(null);
    setPhotoSrc(src);
    setStep("result");
    try {
      const url = nextMode === "pose" ? await renderPoseShot(src, animalId) : await renderTrendCollage(src);
      setResultSrc(url);
    } finally {
      setBusy(false);
    }
  };

  const snapPhoto = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight || busy) return;
    setBusy(true);
    try {
      const c = document.createElement("canvas");
      // Match the 3:4 viewfinder: a centre crop of what object-fit: cover shows in a portrait stage.
      const targetRatio = 3 / 4;
      let sw = v.videoWidth;
      let sh = v.videoHeight;
      if (sw / sh > targetRatio) sw = sh * targetRatio;
      else sh = sw / targetRatio;
      sw = Math.min(sw, v.videoWidth);
      sh = Math.min(sh, v.videoHeight);
      c.width = Math.round(sw);
      c.height = Math.round(sh);
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const sx = (v.videoWidth - sw) / 2;
      const sy = (v.videoHeight - sh) / 2;
      if (facing === "user") {
        ctx.translate(c.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/jpeg", 0.92));
      const compressed = blob ? await compressPhotoBlob(blob) : c.toDataURL("image/jpeg", 0.88);
      if (compressed) await develop(compressed, mode);
    } finally {
      setBusy(false);
    }
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || busy) return;
    setBusy(true);
    try {
      const compressed = await compressPhotoBlob(file);
      if (compressed) await develop(compressed, mode);
    } finally {
      setBusy(false);
    }
  };

  const filename = `offday-${animalId}-${mode}.jpg`;
  const shareTitle = lang === "vi" ? animalName.vi : animalName.en;

  const onSave = () => {
    if (!resultSrc) return;
    downloadDataUrl(resultSrc, filename);
    setNote(copy.saved);
  };

  const onShare = async () => {
    if (!resultSrc) return;
    const outcome = await shareImage(resultSrc, {
      title: shareTitle,
      text: shareTitle,
      filename,
    });
    if (outcome === "cancelled") return;
    setNote(outcome === "shared" ? copy.shared : copy.saved);
  };

  const shown = resultSrc || photoSrc;

  return (
    <div className="od-v2-photo-studio" role="dialog" aria-modal="true" aria-label={copy.dialog}>
      <div className="od-v2-ps-head">
        <span className="od-v2-ps-title">{copy.title}</span>
        <span className="od-v2-ps-head-actions">
          <button
            type="button"
            className="od-v2-ps-lang"
            data-testid="od-photo-lang"
            aria-label={lang === "en" ? "Tiếng Việt" : "English"}
            onClick={() => setLang((v) => (v === "en" ? "vi" : "en"))}
          >
            {lang === "en" ? "VI" : "EN"}
          </button>
          <button type="button" className="od-v2-ps-close" aria-label={copy.close} onClick={onCancel}>
            <V2Icon name="ic_close.svg" size={20} />
          </button>
        </span>
      </div>

      <div className="od-v2-ps-modes" role="tablist" aria-label={copy.title}>
        {(["pose", "collage"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            data-testid={id === "pose" ? "od-photo-mode-pose" : "od-photo-mode-collage"}
            className={`od-v2-ps-mode${mode === id ? " is-on" : ""}`}
            onClick={() => {
              setMode(id);
              if (step === "result") {
                setStep("capture");
                setResultSrc("");
                setPhotoSrc("");
              }
            }}
          >
            {id === "pose" ? copy.pose : copy.collage}
          </button>
        ))}
      </div>
      <p className="od-v2-ps-hint">{mode === "pose" ? copy.poseHint : copy.collageHint}</p>

      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => void onPickFile(e)} />

      <div
        className={`od-v2-ps-stage${mode === "collage" && step === "result" ? " is-collage" : " is-paper"}`}
        data-testid="od-photo-live"
      >
        {step === "result" && shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="od-v2-ps-preview" data-testid="od-photo-result" src={shown} alt="" />
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`od-v2-ps-video${facing === "user" ? " is-mirror" : ""}`}
          />
        )}
        {mode === "pose" && (step === "capture" || !resultSrc) ? <PoseOverlay animalId={animalId} /> : null}
        {step === "capture" && mode === "collage" ? <ViewfinderMarks /> : null}
        {step === "capture" && !camReady ? (
          <div className="od-v2-ps-empty">
            <p>{camError ? copy.camOff : copy.camWait}</p>
          </div>
        ) : null}
        {busy ? (
          <div className="od-v2-ps-empty is-busy" role="status">
            <p>{copy.developing}</p>
          </div>
        ) : null}
        {step === "capture" && camReady ? (
          <button type="button" className="od-v2-ps-flip" aria-label={copy.flip} onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}>
            ↻
          </button>
        ) : null}
      </div>

      {step === "capture" ? (
        <div className="od-v2-ps-actions">
          <button type="button" className="od-v2-ps-btn secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
            {copy.library}
          </button>
          <button type="button" className="od-v2-ps-shutter" aria-label={copy.shutter} onClick={() => void snapPhoto()} disabled={!camReady || busy}>
            <span />
          </button>
          <button type="button" className="od-v2-ps-btn secondary" onClick={onCancel}>
            {copy.cancel}
          </button>
        </div>
      ) : (
        <>
          <div className="od-v2-ps-actions">
            <button
              type="button"
              className="od-v2-ps-btn secondary"
              onClick={() => {
                setStep("capture");
                setResultSrc("");
                setPhotoSrc("");
                setNote(null);
              }}
            >
              {copy.retake}
            </button>
            <button type="button" className="od-v2-ps-btn secondary" data-testid="od-photo-save" onClick={onSave} disabled={!resultSrc || busy}>
              {copy.save}
            </button>
            <button type="button" className="od-v2-ps-btn secondary" data-testid="od-photo-share" onClick={() => void onShare()} disabled={!resultSrc || busy}>
              {copy.share}
            </button>
          </div>
          <button
            type="button"
            className="od-v2-ps-btn primary od-v2-ps-use"
            onClick={() => resultSrc && onConfirm({ mode, dataUrl: resultSrc })}
            disabled={!resultSrc || busy}
          >
            {copy.use}
          </button>
          {note ? (
            <p className="od-v2-ps-note" role="status">
              {note}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
