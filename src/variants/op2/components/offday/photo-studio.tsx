"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalizedText } from "@/types/domain";
import { renderPoseShot, renderTrendCollage, type PhotoMode } from "@/variants/op2/lib/offday/collage";
import { compressPhotoBlob } from "@/variants/op2/lib/offday/drawing";
import {
  NHI_FILTERS,
  defaultCaptionFor,
  formatTimeHHMM,
  pickRandomFilter,
  randomSeed,
  renderNhiFilter,
  type NhiFilterId,
} from "@/variants/op2/lib/offday/nhi-filters";
import { segmentPerson, type PersonMaskResult } from "@/variants/op2/lib/offday/person-segment";
import { downloadDataUrl, shareImage } from "@/variants/op2/lib/offday/share-image";
import { AnimatedFlowerOverlay } from "./flower-overlay";
import { PoseOverlay, ViewfinderMarks } from "./pose-frames";
import { V2_LOGO } from "./v2";

export interface PhotoShot {
  mode: NhiFilterId | PhotoMode;
  dataUrl: string;
}

interface PhotoStudioProps {
  animalId: string;
  animalName: LocalizedText;
  onCancel: () => void;
  onConfirm: (shot: PhotoShot) => void;
}

type StudioStep = "capture" | "review" | "filter";
type ZoomLevel = 0.5 | 1 | 2.5;
const ZOOM_LEVELS: readonly ZoomLevel[] = [0.5, 1, 2.5];

/**
 * Offđây Camera Studio — 3-step flow designed by Nhi (17/12/2026):
 *   1. capture : live camera (zoom 0,5 / 1x / 2,5, flip, shutter, library)
 *   2. review  : keep shooting multiple shots, download any shot, tick to pick
 *   3. filter  : 5 hand-drawn filter icons across 3 families + Random dice
 *                + density slider + editable caption + download + tick confirm
 */
export function PhotoStudio({ animalId, animalName, onCancel, onConfirm }: PhotoStudioProps) {
  const [step, setStep] = useState<StudioStep>("capture");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [shots, setShots] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [filterId, setFilterId] = useState<NhiFilterId>("flower");
  const [density, setDensity] = useState(0.65);
  const [seed, setSeed] = useState(() => randomSeed());
  const [caption, setCaption] = useState("");
  const [timeText, setTimeText] = useState(() => formatTimeHHMM());
  const [filteredSrc, setFilteredSrc] = useState("");
  const [camError, setCamError] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [hwZoomSupported, setHwZoomSupported] = useState(false);
  const [legacyMode, setLegacyMode] = useState<PhotoMode | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const renderJobRef = useRef(0);
  const [camRetryKey, setCamRetryKey] = useState(0);
  const [personMask, setPersonMask] = useState<PersonMaskResult | null>(null);
  const [segmenting, setSegmenting] = useState(false);

  const selectedPhoto = shots[activeIndex] ?? "";
  const activeFilterMeta = NHI_FILTERS.find((f) => f.id === filterId) ?? NHI_FILTERS[0]!;
  const animalNameVi = animalName.vi;

  // Start / stop webcam when on the capture step (camera-only, no library upload).
  useEffect(() => {
    if (step !== "capture") return;
    let active = true;
    setCamError(false);
    setCamReady(false);
    setHwZoomSupported(false);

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
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as { zoom?: { min: number; max: number } } | undefined;
        if (caps?.zoom && typeof track?.applyConstraints === "function") {
          setHwZoomSupported(true);
        }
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
  }, [step, facing, camRetryKey]);

  // Apply hardware zoom when available on mobile cameras.
  useEffect(() => {
    if (!hwZoomSupported || step !== "capture") return;
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track?.applyConstraints) return;
    const caps = track.getCapabilities?.() as { zoom?: { min: number; max: number } } | undefined;
    if (!caps?.zoom) return;
    const clamped = Math.max(caps.zoom.min, Math.min(caps.zoom.max, zoom));
    track.applyConstraints({ advanced: [{ zoom: clamped } as MediaTrackConstraintSet] }).catch(() => {});
  }, [zoom, hwZoomSupported, step]);

  // Run client-side person segmentation once per selected photo for depth-layered flowers.
  useEffect(() => {
    if (step !== "filter" || !selectedPhoto) return;
    let alive = true;
    setSegmenting(true);
    setPersonMask(null);
    segmentPerson(selectedPhoto)
      .then((res) => {
        if (alive) setPersonMask(res);
      })
      .finally(() => {
        if (alive) setSegmenting(false);
      });
    return () => {
      alive = false;
    };
  }, [step, selectedPhoto]);

  // Re-render filtered canvas whenever filter settings change on step 3.
  // Note: `flower` uses the live 60fps <AnimatedFlowerOverlay /> in preview,
  // and bakes high-res JPEG only on Download / Confirm.
  useEffect(() => {
    if (step !== "filter" || !selectedPhoto) return;
    if (!legacyMode && filterId === "flower") {
      setFilteredSrc("");
      setBusy(false);
      return;
    }
    const job = ++renderJobRef.current;
    const timer = window.setTimeout(() => {
      setBusy(true);
      const promise = legacyMode
        ? legacyMode === "pose"
          ? renderPoseShot(selectedPhoto, animalId)
          : renderTrendCollage(selectedPhoto)
        : renderNhiFilter(selectedPhoto, {
            filterId,
            animalId,
            animalNameVi,
            density,
            seed,
            caption: caption.trim() || defaultCaptionFor(animalId, animalNameVi, filterId),
            timeText,
            width: 960,
          });
      promise
        .then((url) => {
          if (renderJobRef.current === job) setFilteredSrc(url);
        })
        .finally(() => {
          if (renderJobRef.current === job) setBusy(false);
        });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [step, selectedPhoto, filterId, animalId, animalNameVi, density, seed, caption, timeText, legacyMode]);

  const showToast = useCallback((msg: string) => {
    setNote(msg);
    window.setTimeout(() => {
      setNote((cur) => (cur === msg ? null : cur));
    }, 2200);
  }, []);

  const addShot = (dataUrl: string) => {
    setShots((prev) => {
      const next = [...prev, dataUrl];
      setActiveIndex(next.length - 1);
      return next;
    });
    setTimeText(formatTimeHHMM());
    setStep("review");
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

      // Simulate digital zoom when hardware zoom isn't supported.
      const digitalZoom = !hwZoomSupported && zoom > 1 ? zoom : 1;
      sw = Math.min(sw / digitalZoom, v.videoWidth);
      sh = Math.min(sh / digitalZoom, v.videoHeight);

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
      if (compressed) addShot(compressed);
    } finally {
      setBusy(false);
    }
  };

  const downloadCurrent = async () => {
    if (!selectedPhoto) return;
    if (step === "filter" && !legacyMode && filterId === "flower") {
      setBusy(true);
      try {
        const baked = await renderNhiFilter(selectedPhoto, {
          filterId,
          animalId,
          animalNameVi,
          density,
          seed,
          timeText,
          width: 1080,
          personCutoutUrl: personMask?.cutoutUrl ?? null,
        });
        downloadDataUrl(baked, `offday-${animalId}-flower.jpg`);
        showToast("Đã tải ảnh về máy.");
      } finally {
        setBusy(false);
      }
      return;
    }
    const src = step === "filter" ? filteredSrc || selectedPhoto : selectedPhoto;
    const modeTag = step === "filter" ? (legacyMode ?? filterId) : "raw";
    downloadDataUrl(src, `offday-${animalId}-${modeTag}.jpg`);
    showToast("Đã tải ảnh về máy.");
  };

  const shareCurrent = async () => {
    if (!selectedPhoto) return;
    const modeTag = legacyMode ?? filterId;
    let src = filteredSrc || selectedPhoto;
    if (!legacyMode && filterId === "flower") {
      setBusy(true);
      try {
        src = await renderNhiFilter(selectedPhoto, {
          filterId,
          animalId,
          animalNameVi,
          density,
          seed,
          timeText,
          width: 1080,
          personCutoutUrl: personMask?.cutoutUrl ?? null,
        });
      } finally {
        setBusy(false);
      }
    }
    const outcome = await shareImage(src, {
      title: animalNameVi,
      text: animalNameVi,
      filename: `offday-${animalId}-${modeTag}.jpg`,
    });
    if (outcome === "cancelled") return;
    showToast(outcome === "shared" ? "Đã mở bảng chia sẻ." : "Đã tải ảnh về máy.");
  };

  const handleRandom = () => {
    setLegacyMode(null);
    const nextFilter = pickRandomFilter(filterId);
    setFilterId(nextFilter);
    setSeed(randomSeed());
    setCaption("");
  };

  const handleConfirm = async () => {
    if (!selectedPhoto || busy) return;
    if (legacyMode) {
      const out = filteredSrc || selectedPhoto;
      onConfirm({ mode: legacyMode, dataUrl: out });
      return;
    }
    setBusy(true);
    try {
      const finalUrl = await renderNhiFilter(selectedPhoto, {
        filterId,
        animalId,
        animalNameVi,
        density,
        seed,
        caption: caption.trim() || defaultCaptionFor(animalId, animalNameVi, filterId),
        timeText,
        width: 1080,
        personCutoutUrl: filterId === "flower" ? personMask?.cutoutUrl ?? null : null,
      });
      onConfirm({ mode: filterId, dataUrl: finalUrl });
    } finally {
      setBusy(false);
    }
  };

  const cssZoomScale = !hwZoomSupported && zoom > 1 ? zoom : 1;
  const videoTransform = `${facing === "user" ? "scaleX(-1) " : ""}${cssZoomScale > 1 ? `scale(${cssZoomScale})` : ""}`.trim();

  return (
    <div className="od-nhi-studio" role="dialog" aria-modal="true" aria-label="Chụp ảnh Offđây">
      {/* Header logo */}
      <div className="od-nhi-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="od-nhi-logo" src={V2_LOGO} alt="offđây" />
        {step === "filter" ? (
          <button type="button" className="od-nhi-lib-pill" onClick={() => void shareCurrent()} disabled={busy}>
            Chia sẻ
          </button>
        ) : null}
      </div>

      {/* Organic hand-drawn camera / photo stage */}
      <div className="od-nhi-stage" data-testid={`od-nhi-stage-${step}`}>
        {step === "capture" ? (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="od-nhi-video"
              style={videoTransform ? { transform: videoTransform } : undefined}
            />
            {legacyMode === "pose" ? <PoseOverlay animalId={animalId} /> : null}
            {legacyMode === "collage" ? <ViewfinderMarks /> : null}
            {!camReady ? (
              <div className="od-nhi-empty">
                <p>
                  {camError
                    ? "Cần cấp quyền camera để chụp ảnh thật tại chuồng thú."
                    : "Đang bật camera…"}
                </p>
                {camError ? (
                  <button
                    type="button"
                    className="od-nhi-empty-btn"
                    onClick={() => setCamRetryKey((k) => k + 1)}
                  >
                    Thử bật lại camera
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className="od-nhi-zoom-bar" role="group" aria-label="Zoom camera">
              {ZOOM_LEVELS.map((z) => (
                <button
                  key={z}
                  type="button"
                  className={zoom === z ? "is-on" : ""}
                  aria-pressed={zoom === z}
                  onClick={() => setZoom(z)}
                >
                  {z === 0.5 ? "0,5" : z === 1 ? "1x" : "2,5"}
                </button>
              ))}
            </div>
          </>
        ) : step === "review" ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="od-nhi-preview" src={selectedPhoto} alt={animalNameVi} />
            <button
              type="button"
              className="od-nhi-dl-badge"
              aria-label="Tải ảnh"
              data-testid="od-nhi-review-download"
              onClick={() => void downloadCurrent()}
            >
              <DownloadIcon />
            </button>
          </>
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={`od-nhi-preview${!legacyMode && filterId === "flower" ? "" : " is-filtered"}`}
              data-testid="od-photo-result"
              src={!legacyMode && filterId === "flower" ? selectedPhoto : filteredSrc || selectedPhoto}
              alt={animalNameVi}
            />
            {!legacyMode && filterId === "flower" ? (
              <>
                <AnimatedFlowerOverlay density={density} seed={seed} personMask={personMask} />
                {personMask ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="od-nhi-person-top"
                    src={personMask.cutoutUrl}
                    alt=""
                    aria-hidden
                  />
                ) : null}
                <span className="od-nhi-seg-pill" data-testid="od-nhi-seg-status">
                  {segmenting
                    ? "Đang nhận diện người…"
                    : personMask
                      ? "✓ Hoa sau người"
                      : "Tự động rải viền"}
                </span>
              </>
            ) : null}
            {busy ? (
              <div className="od-nhi-busy" role="status">
                Đang áp filter…
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Multi-shot strip on review step */}
      {step === "review" && shots.length > 1 ? (
        <div className="od-nhi-strip" role="list" aria-label="Ảnh đã chụp">
          {shots.map((src, i) => (
            <button
              key={i}
              type="button"
              role="listitem"
              className={`od-nhi-thumb${i === activeIndex ? " is-on" : ""}`}
              onClick={() => setActiveIndex(i)}
              aria-label={`Chọn ảnh ${i + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      ) : null}

      {/* Controls per step */}
      {step === "capture" ? (
        <div className="od-nhi-bottom">
          <button type="button" className="od-nhi-icon-btn" aria-label="Về trang chủ" onClick={onCancel}>
            <CloseIcon />
          </button>
          <button
            type="button"
            className="od-nhi-shutter"
            aria-label="Chụp ảnh"
            data-testid="od-nhi-shutter"
            onClick={() => void snapPhoto()}
            disabled={!camReady || busy}
          >
            <span />
          </button>
          <button
            type="button"
            className="od-nhi-icon-btn"
            aria-label="Lật camera trước sau"
            onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
          >
            <FlipIcon />
          </button>
        </div>
      ) : step === "review" ? (
        <div className="od-nhi-bottom">
          <button type="button" className="od-nhi-icon-btn" aria-label="Về trang chủ" onClick={onCancel}>
            <CloseIcon />
          </button>
          <button
            type="button"
            className="od-nhi-shutter"
            aria-label="Chụp thêm ảnh"
            onClick={() => setStep("capture")}
          >
            <span />
          </button>
          <button
            type="button"
            className="od-nhi-icon-btn"
            aria-label="Chọn ảnh này"
            data-testid="od-nhi-pick-photo"
            onClick={() => {
              setLegacyMode(null);
              setStep("filter");
            }}
          >
            <CheckIcon />
          </button>
        </div>
      ) : (
        <div className="od-nhi-filter-panel">
          {/* Random dice + 5 circular filter icons */}
          <div className="od-nhi-dice-row">
            <button
              type="button"
              className="od-nhi-dice"
              aria-label="Random filter"
              data-testid="od-nhi-random"
              onClick={handleRandom}
            >
              <DiceIcon />
            </button>
            <span className="od-nhi-filter-name">{legacyMode ? (legacyMode === "pose" ? "Khung pose" : "Collage") : activeFilterMeta.label}</span>
          </div>

          <div className="od-nhi-filter-row" role="tablist" aria-label="Các filter để chọn">
            {NHI_FILTERS.map((f) => {
              const active = !legacyMode && filterId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={f.label}
                  data-testid={`od-nhi-filter-${f.id}`}
                  className={`od-nhi-circle${active ? " is-on" : ""}`}
                  onClick={() => {
                    setLegacyMode(null);
                    setFilterId(f.id);
                    if (f.id === "animal-frame") setCaption("");
                  }}
                >
                  <FilterGlyph id={f.id} />
                </button>
              );
            })}
          </div>

          {!legacyMode && activeFilterMeta.hasCaption ? (
            <input
              type="text"
              className="od-nhi-caption-input"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={defaultCaptionFor(animalId, animalNameVi, filterId)}
              maxLength={48}
              aria-label="Chỉnh chữ trên ảnh"
            />
          ) : null}

          <div className="od-nhi-bottom is-filter">
            <button
              type="button"
              className="od-nhi-icon-btn sm"
              aria-label="Tải ảnh"
              data-testid="od-photo-save"
              onClick={() => void downloadCurrent()}
            >
              <DownloadIcon />
            </button>
            <label className="od-nhi-slider-wrap" aria-label="Điều chỉnh tỉ lệ các icon hiển thị">
              <span className="od-nhi-slider-cap">|</span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={density}
                onChange={(e) => setDensity(Number(e.target.value))}
                className="od-nhi-slider"
              />
              <span className="od-nhi-slider-cap">|</span>
            </label>
            <button
              type="button"
              className="od-nhi-icon-btn sm"
              aria-label="Chốt ảnh"
              data-testid="od-nhi-confirm"
              onClick={() => void handleConfirm()}
              disabled={busy}
            >
              <CheckIcon />
            </button>
          </div>
        </div>
      )}

      {note ? (
        <p className="od-nhi-toast" role="status">
          {note}
        </p>
      ) : null}
    </div>
  );
}

function FilterGlyph({ id }: { id: NhiFilterId }) {
  switch (id) {
    case "flower":
      return (
        <svg viewBox="0 0 40 40" width="28" height="28" fill="none" aria-hidden>
          <path
            d="M20 8c3.6 0 4.8 4.4 2.7 6.5 2.5-.8 6.4 1.3 5.2 4.8-.9 2.7-4.5 2.7-6.3 1.4 1.7 2.2 1.1 6.2-2.2 7-3 .7-4.7-2.6-4.2-4.8-1.9 1.6-6 1.5-6.7-2-.6-3 2.5-4.7 4.7-4.1-2-1.8-1.7-6.3 2.2-6.8 1.5-.2 2.9.6 3.6 1.8C19.2 9.4 19.6 8 20 8Z"
            stroke="#181818"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <circle cx="19.5" cy="19.5" r="2.6" stroke="#181818" strokeWidth="2" />
        </svg>
      );
    case "polaroid":
      return <span className="od-nhi-glyph-p">P</span>;
    case "animal-frame":
      return (
        <svg viewBox="0 0 40 40" width="28" height="28" fill="none" aria-hidden>
          <path
            d="M11 24c0-5 4-8 10-8 2-3 4-5 7-4 1 1 0 3-1 4 3 1 4 4 4 8v6h-4v-5h-8v5h-4v-6Z"
            stroke="#181818"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "split-caption":
      return (
        <svg viewBox="0 0 40 40" width="28" height="28" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="14" stroke="#181818" strokeWidth="2" />
          <line x1="6" y1="20" x2="34" y2="20" stroke="#181818" strokeWidth="2" />
        </svg>
      );
    case "split-solid":
      return (
        <svg viewBox="0 0 40 40" width="28" height="28" fill="none" aria-hidden>
          <path d="M6 20 A14 14 0 0 0 34 20 Z" fill="#F9F37B" />
          <circle cx="20" cy="20" r="14" stroke="#181818" strokeWidth="2" />
          <line x1="6" y1="20" x2="34" y2="20" stroke="#181818" strokeWidth="2" />
        </svg>
      );
  }
}

function CloseIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden>
      <path d="M6 6L22 22M22 6L6 22" stroke="#181818" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden>
      <path d="M5 15L11.5 21.5L23 7.5" stroke="#181818" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden>
      <path d="M14 5V19M14 19L8 13.5M14 19L20 13.5M6 23H22" stroke="#181818" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FlipIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden>
      <path d="M21 11C19.8 7.8 16.9 5.5 13.5 5.5C9.4 5.5 6 8.9 6 13M22 7.5V11.5H18" stroke="#181818" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 17C8.2 20.2 11.1 22.5 14.5 22.5C18.6 22.5 22 19.1 22 15M6 20.5V16.5H10" stroke="#181818" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DiceIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="4" stroke="#181818" strokeWidth="2" />
      <circle cx="8" cy="8" r="1.4" fill="#181818" />
      <circle cx="16" cy="8" r="1.4" fill="#181818" />
      <circle cx="12" cy="12" r="1.4" fill="#181818" />
      <circle cx="8" cy="16" r="1.4" fill="#181818" />
      <circle cx="16" cy="16" r="1.4" fill="#181818" />
    </svg>
  );
}
