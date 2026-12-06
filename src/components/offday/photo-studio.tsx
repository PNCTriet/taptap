"use client";

import { useEffect, useRef, useState } from "react";
import {
  BOARD_H,
  BOARD_W,
  compressPhotoBlob,
  getPhotoFilter,
  PHOTO_FILTERS,
  type PhotoFilterId,
} from "@/lib/offday/drawing";
import { renderFilteredDataUrl } from "@/lib/offday/photo-filters";
import { V2_LOGO, V2Icon } from "./v2";

export interface PhotoBackdrop {
  src: string;
  gradedSrc: string;
  filterId: PhotoFilterId;
  frame: boolean;
}

interface PhotoStudioProps {
  initial?: PhotoBackdrop | null;
  onCancel: () => void;
  onConfirm: (backdrop: PhotoBackdrop) => void;
}

const MAX_ZOOM = 5;

export function PhotoStudio({ initial, onCancel, onConfirm }: PhotoStudioProps) {
  const [step, setStep] = useState<"capture" | "filter">(initial ? "filter" : "capture");
  const [photoSrc, setPhotoSrc] = useState<string>(initial?.src ?? "");
  const [filterId, setFilterId] = useState<PhotoFilterId>(initial?.filterId ?? "daylight");
  const [frame, setFrame] = useState<boolean>(initial?.frame ?? true);
  const [previewSrc, setPreviewSrc] = useState<string>(initial?.gradedSrc ?? initial?.src ?? "");
  const [thumbs, setThumbs] = useState<Partial<Record<PhotoFilterId, string>>>({});
  const [camError, setCamError] = useState<string | null>(null);
  const [camReady, setCamReady] = useState(false);
  const [busy, setBusy] = useState(false);

  /** Pinch zoom on the live camera: 1× to MAX_ZOOM×. Uses the camera's own zoom when it has one. */
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const pinch = useRef<{ startDist: number; startZoom: number }>({ startDist: 0, startZoom: 1 });
  const hwZoom = useRef<{ min: number; max: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step !== "capture") return;
    let active = true;
    setCamError(null);
    setCamReady(false);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCamError("Thiết bị không hỗ trợ camera trực tiếp. Bạn chọn ảnh từ thư viện nhé!");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        zoomRef.current = 1;
        setZoom(1);
        const track = stream.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() ?? {}) as { zoom?: { min: number; max: number } };
        hwZoom.current = caps.zoom && caps.zoom.max > caps.zoom.min ? { min: caps.zoom.min, max: caps.zoom.max } : null;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setCamReady(true);
      })
      .catch(() => {
        if (!active) return;
        setCamError("Chưa mở được camera. Bạn bấm Thư viện để chọn ảnh có sẵn nhé!");
      });

    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [step]);

  // Generate mini Dazz/IG filter thumbnails once per captured/picked photo
  useEffect(() => {
    if (step !== "filter" || !photoSrc) return;
    let cancelled = false;
    setThumbs({});
    Promise.all(
      PHOTO_FILTERS.map(async (f) => [f.id, await renderFilteredDataUrl(photoSrc, f.id, 108, 108)] as const)
    ).then((entries) => {
      if (cancelled) return;
      const map: Partial<Record<PhotoFilterId, string>> = {};
      for (const [id, url] of entries) map[id] = url;
      setThumbs(map);
    });
    return () => {
      cancelled = true;
    };
  }, [step, photoSrc]);

  // Render full-resolution Dazz/IG graded preview when filterId changes
  useEffect(() => {
    if (step !== "filter" || !photoSrc) return;
    let cancelled = false;
    if (filterId === "original") {
      setPreviewSrc(photoSrc);
      return;
    }
    renderFilteredDataUrl(photoSrc, filterId, BOARD_W * 2, BOARD_H * 2).then((url) => {
      if (!cancelled) setPreviewSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [step, photoSrc, filterId]);

  /** Camera zoom when the phone exposes it (sharper), otherwise a digital crop. */
  const applyZoom = (next: number) => {
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    zoomRef.current = z;
    setZoom(z);
    const hw = hwZoom.current;
    const track = streamRef.current?.getVideoTracks()[0];
    if (hw && track) {
      const value = Math.min(hw.max, Math.max(hw.min, hw.min * z));
      void track.applyConstraints({ advanced: [{ zoom: value } as MediaTrackConstraintSet] }).catch(() => {
        hwZoom.current = null;
      });
    }
  };
  /** Part of the zoom the camera could not do itself, applied as a centre crop. */
  const digitalZoom = () => {
    const hw = hwZoom.current;
    if (!hw) return zoom;
    return Math.max(1, (hw.min * zoom) / hw.max);
  };

  // Pinch with two fingers on the viewfinder. Native touch listeners (not passive) so iOS Safari
  // does not zoom the whole page instead.
  const liveRef = useRef<HTMLDivElement | null>(null);
  const applyZoomRef = useRef(applyZoom);
  applyZoomRef.current = applyZoom;
  useEffect(() => {
    const el = liveRef.current;
    if (!el || step !== "capture") return;
    const dist = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY) || 1;
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      pinch.current.startDist = dist(e.touches);
      pinch.current.startZoom = zoomRef.current;
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch.current.startDist) return;
      e.preventDefault();
      applyZoomRef.current(pinch.current.startZoom * (dist(e.touches) / pinch.current.startDist));
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch.current.startDist = 0;
    };
    const stopGesture = (e: Event) => e.preventDefault();
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    el.addEventListener("gesturestart", stopGesture);
    el.addEventListener("gesturechange", stopGesture);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("gesturestart", stopGesture);
      el.removeEventListener("gesturechange", stopGesture);
    };
  }, [step, frame, camReady]);

  const snapPhoto = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight || busy) return;
    setBusy(true);
    try {
      const c = document.createElement("canvas");
      // Keep what the zoomed viewfinder shows: a centre crop of the frame.
      const crop = digitalZoom();
      const sw = v.videoWidth / crop;
      const sh = v.videoHeight / crop;
      c.width = Math.round(sw);
      c.height = Math.round(sh);
      c.getContext("2d")?.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/jpeg", 0.92));
      const compressed = blob ? await compressPhotoBlob(blob) : c.toDataURL("image/jpeg", 0.88);
      if (compressed) {
        setPhotoSrc(compressed);
        setPreviewSrc(compressed);
        setStep("filter");
      }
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
      if (compressed) {
        setPhotoSrc(compressed);
        setPreviewSrc(compressed);
        setStep("filter");
      }
    } finally {
      setBusy(false);
    }
  };

  const activeSpec = getPhotoFilter(filterId);

  const renderFilterStrip = () => (
    <>
      <div className="od-v2-ps-filters" role="listbox" aria-label="Filter màu">
        {PHOTO_FILTERS.map((f) => {
          const selected = f.id === filterId;
          const thumbSrc = step === "filter" && thumbs[f.id] ? thumbs[f.id] : photoSrc || undefined;
          return (
            <button
              key={f.id}
              type="button"
              role="option"
              aria-selected={selected}
              className={`od-v2-ps-filter${selected ? " is-on" : ""}`}
              onClick={() => setFilterId(f.id)}
            >
              <span className="thumb">
                {thumbSrc ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={thumbSrc} alt="" />
                ) : (
                  <span
                    className="swatch-preview"
                    style={{ filter: f.previewCss }}
                  />
                )}
                <span className="tag">{f.tag}</span>
              </span>
              <span className="lbl">{f.label}</span>
            </button>
          );
        })}
      </div>

      <div className="od-v2-ps-row">
        <button
          type="button"
          role="switch"
          aria-checked={frame}
          className={`od-v2-ps-chip${frame ? " is-on" : ""}`}
          onClick={() => setFrame((v) => !v)}
        >
          Khung &ldquo;off đây&rdquo;: {frame ? "Bật" : "Tắt"}
        </button>
      </div>
    </>
  );

  const renderLiveViewfinder = () => {
    const videoEl = (
      <div
        className="od-v2-ps-live-wrap"
        ref={liveRef}
        style={{ touchAction: "none" }}
        data-testid="od-photo-live"
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="od-v2-ps-video"
          style={{ filter: activeSpec.previewCss, transform: `scale(${digitalZoom()})` }}
        />
        {camReady ? (
          <div className="od-v2-ps-zooms" role="group" aria-label="Zoom">
            {[1, 2, 3].map((z) => {
              const on = (zoom < 1.5 ? 1 : zoom < 2.5 ? 2 : 3) === z;
              return (
                <button key={z} type="button" aria-pressed={on} className={on ? "on" : ""} onClick={() => applyZoom(z)}>
                  {on ? `${zoom.toFixed(1)}×` : `${z}×`}
                </button>
              );
            })}
          </div>
        ) : null}
        {activeSpec.leak ? <span className={`od-v2-ps-leak ${activeSpec.leak}`} aria-hidden /> : null}
        {activeSpec.vignette > 0 ? (
          <span
            className="od-v2-ps-vig"
            style={{ opacity: Math.min(1, activeSpec.vignette * 1.6) }}
            aria-hidden
          />
        ) : null}
      </div>
    );

    if (frame) {
      return (
        <div className="od-v2-photo-frame">
          <div className="od-v2-photo-frame-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={V2_LOGO} alt="off đây" />
          </div>
          <div className="od-v2-photo-frame-win">{videoEl}</div>
        </div>
      );
    }
    return videoEl;
  };

  return (
    <div className="od-v2-photo-studio" role="dialog" aria-modal="true" aria-label="Chụp ảnh và chọn filter">
      <div className="od-v2-ps-head">
        <span className="od-v2-ps-title">
          {step === "capture" ? "Chụp ảnh & chọn filter" : "Chỉnh lại & vẽ lên ảnh"}
        </span>
        <button type="button" className="od-v2-ps-close" aria-label="Đóng" onClick={onCancel}>
          <V2Icon name="ic_close.svg" size={20} />
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => void onPickFile(e)}
      />

      {step === "capture" ? (
        <>
          <div className={`od-v2-ps-stage${frame ? " has-frame" : ""}`}>
            {renderLiveViewfinder()}
            {!camReady ? (
              <div className="od-v2-ps-empty">
                <p>{camError ?? "Đang bật camera..."}</p>
                <button
                  type="button"
                  className="od-v2-ps-btn secondary"
                  onClick={() => fileRef.current?.click()}
                >
                  Chọn ảnh từ thư viện
                </button>
              </div>
            ) : null}
          </div>

          {renderFilterStrip()}

          <div className="od-v2-ps-actions">
            <button
              type="button"
              className="od-v2-ps-btn secondary"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              Thư viện
            </button>
            <button
              type="button"
              className="od-v2-ps-shutter"
              aria-label="Chụp ảnh"
              onClick={() => void snapPhoto()}
              disabled={!camReady || busy}
            >
              <span />
            </button>
            <button type="button" className="od-v2-ps-btn secondary" onClick={onCancel}>
              Hủy
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={`od-v2-ps-stage${frame ? " has-frame" : ""}`}>
            {frame ? (
              <div className="od-v2-photo-frame">
                <div className="od-v2-photo-frame-head">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={V2_LOGO} alt="off đây" />
                </div>
                <div className="od-v2-photo-frame-win">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewSrc || photoSrc} alt="Ảnh vừa chụp" />
                </div>
              </div>
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img className="od-v2-ps-preview" src={previewSrc || photoSrc} alt="Ảnh vừa chụp" />
            )}
          </div>

          {renderFilterStrip()}

          <div className="od-v2-ps-actions">
            <button
              type="button"
              className="od-v2-ps-btn secondary"
              onClick={() => setStep("capture")}
            >
              Chụp lại
            </button>
            <button
              type="button"
              className="od-v2-ps-btn primary"
              onClick={() =>
                onConfirm({
                  src: photoSrc,
                  gradedSrc: previewSrc || photoSrc,
                  filterId,
                  frame,
                })
              }
            >
              Vẽ lên ảnh
            </button>
          </div>
        </>
      )}
    </div>
  );
}
