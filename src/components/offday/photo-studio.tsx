"use client";

import { useEffect, useRef, useState } from "react";
import { maskSrc, outlineSrc, stickerSrc } from "@/data/offday/stickers";
import { compressPhotoBlob } from "@/lib/offday/drawing";
import { PHOTO_MODES, renderFilterShot, type PhotoMode } from "@/lib/offday/filters";
import type { LocalizedText } from "@/types/domain";
import { pilotLog } from "@/lib/offday/pilot-track";
import { OdLang, OdLogo, type Lang } from "./ink";

export interface PhotoShot {
  mode: PhotoMode;
  dataUrl: string;
}

interface PhotoStudioProps {
  animalId: string;
  animalName: LocalizedText;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onCancel: () => void;
  onConfirm: (shot: PhotoShot) => void;
}

const COPY = {
  en: {
    frame: "Frame",
    mask: "Cutout",
    scatter: "Stickers",
    library: "Library",
    camOff: "Camera is off. Pick a photo from your library.",
    camWait: "Starting camera…",
    flip: "Flip camera",
    shutter: "Take photo",
    close: "Close",
    dialog: "Take a photo",
    zoom: "1x",
  },
  vi: {
    frame: "Khung",
    mask: "Bóng thú",
    scatter: "Sticker",
    library: "Thư viện",
    camOff: "Chưa mở được camera. Chọn ảnh trong thư viện.",
    camWait: "Đang bật camera…",
    flip: "Đổi camera",
    shutter: "Chụp ảnh",
    close: "Đóng",
    dialog: "Chụp ảnh",
    zoom: "1x",
  },
} as const;

const FRAME_IDS = ["huou", "voi", "ngua", "soc", "gaumeo"];
const SCATTER = [
  { id: "huou", left: "2%", top: "4%", size: 64, rot: -16 },
  { id: "voi", left: "72%", top: "2%", size: 70, rot: 12 },
  { id: "soc", left: "4%", top: "78%", size: 62, rot: 10 },
  { id: "casau", left: "68%", top: "80%", size: 74, rot: -8 },
  { id: "meerkat", left: "78%", top: "40%", size: 52, rot: 8 },
  { id: "hama", left: "0%", top: "42%", size: 56, rot: -10 },
];

export function PhotoStudio({ animalId, animalName, lang, onLang, onCancel, onConfirm }: PhotoStudioProps) {
  const [mode, setMode] = useState<PhotoMode>("frame");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [camError, setCamError] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const copy = COPY[lang];
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const name = lang === "vi" ? animalName.vi : animalName.en;
  const mask = maskSrc(animalId);
  const outline = outlineSrc(animalId);

  useEffect(() => {
    let active = true;
    setCamError(false);
    setCamReady(false);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCamError(true);
      pilotLog("camera_fail", { stationId: animalId, step: "camera", payload: { message: "unsupported" } });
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
        pilotLog("camera_ok", { stationId: animalId, step: "camera" });
      })
      .catch(() => {
        if (active) {
          setCamError(true);
          pilotLog("camera_fail", { stationId: animalId, step: "camera", payload: { message: "getUserMedia" } });
        }
      });
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing, animalId]);

  const finish = async (src: string) => {
    setBusy(true);
    try {
      const url = await renderFilterShot(src, animalId, mode);
      onConfirm({ mode, dataUrl: url });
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
      const targetRatio = 3 / 4;
      let sw = v.videoWidth;
      let sh = v.videoHeight;
      if (sw / sh > targetRatio) sw = sh * targetRatio;
      else sh = sw / targetRatio;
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
      if (compressed) await finish(compressed);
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
      if (compressed) await finish(compressed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="od-ink od-cam" role="dialog" aria-modal="true" aria-label={copy.dialog} data-testid="od-photo-live" data-animal={animalId}>
      <div className="od-cam-head">
        <button type="button" className="od-cam-close" aria-label={copy.close} onClick={onCancel}>
          ×
        </button>
        <OdLogo />
        <OdLang lang={lang} onLang={onLang} />
      </div>

      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => void onPickFile(e)} />

      <div className={`od-cam-view${mode === "mask" ? " is-mask" : ""}`}>
        {mode === "mask" ? <div className="od-cam-mask" aria-hidden /> : null}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`${facing === "user" ? "is-mirror" : ""}${mode === "mask" ? " is-cutout" : ""}`}
          style={
            mode === "mask"
              ? {
                  WebkitMaskImage: `url(${mask})`,
                  maskImage: `url(${mask})`,
                }
              : undefined
          }
        />
        {mode === "mask" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="sil" src={outline} alt="" />
        ) : null}
        {mode === "frame" ? (
          <>
            <div className="od-cam-frame-bar top">
              {FRAME_IDS.map((id) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`t-${id}`} src={stickerSrc(id === "huou" ? animalId : id)} alt="" width={52} height={52} />
              ))}
            </div>
            <div className="od-cam-frame-bar bot">
              {FRAME_IDS.map((id) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`b-${id}`} src={stickerSrc(id)} alt="" width={52} height={52} />
              ))}
            </div>
          </>
        ) : null}
        {mode === "scatter" ? (
          <div className="od-cam-scatter">
            {SCATTER.map((spot) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={spot.id}
                className="od-ink-sticker"
                src={stickerSrc(spot.id === "huou" ? animalId : spot.id)}
                alt=""
                style={{ left: spot.left, top: spot.top, width: spot.size, height: spot.size, transform: `rotate(${spot.rot}deg)` }}
              />
            ))}
          </div>
        ) : null}
        {!camReady ? (
          <div className="od-cam-empty">
            <p>{camError ? copy.camOff : copy.camWait}</p>
          </div>
        ) : null}
      </div>

      <div className="od-cam-filters" role="tablist" aria-label={copy.dialog}>
        {PHOTO_MODES.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            data-testid={id === "frame" ? "od-photo-mode-pose" : id === "scatter" ? "od-photo-mode-collage" : "od-photo-mode-mask"}
            className={mode === id ? "is-on" : undefined}
            onClick={() => {
              setMode(id);
              pilotLog("filter_chosen", { stationId: animalId, step: "camera", payload: { filterId: id } });
            }}
          >
            {id === "frame" ? copy.frame : id === "mask" ? copy.mask : copy.scatter}
          </button>
        ))}
      </div>

      <div className="od-cam-controls">
        <button type="button" className="od-cam-zoom" aria-label={copy.zoom}>
          {copy.zoom}
        </button>
        <button type="button" className="od-cam-shutter" aria-label={copy.shutter} onClick={() => void snapPhoto()} disabled={!camReady || busy} data-testid="od-photo-shutter">
          <span />
        </button>
        <button type="button" className="od-cam-flip" aria-label={copy.flip} onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}>
          ↻
        </button>
      </div>
      <p className="od-cam-name">{name}</p>
      <button type="button" className="od-cam-lib" onClick={() => fileRef.current?.click()} disabled={busy}>
        {copy.library}
      </button>
    </div>
  );
}
