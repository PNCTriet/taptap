"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FRAMES } from "@/data/offday/nhi-art";
import type { LocalizedText } from "@/types/domain";
import { compressPhotoBlob } from "@/lib/offday/drawing";
import {
  CAPTION_BOX,
  FRAME_PAD,
  NHI_FILTERS,
  YELLOW,
  defaultCaptionFor,
  formatTimeHHMM,
  frameFor,
  hasCaption,
  pickerIdFor,
  renderNhiFilter,
  rollFilter,
  type NhiFilterId,
  type NhiRenderOptions,
  type OverlayKind,
} from "@/lib/offday/nhi-filters";
import { isOnPerson, segmentPerson, type PersonMaskResult } from "@/lib/offday/person-segment";
import { shareImage } from "@/lib/offday/share-image";
import { StickerOverlay } from "./flower-overlay";
import { Art, HandButton, HandFrame, NhiStage, TapText, at } from "./nhi-ui";

export interface PhotoShot {
  mode: NhiFilterId;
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
/** Label and centre of each zoom step in the design. */
const ZOOMS: ReadonlyArray<{ value: ZoomLevel; label: string; x: number }> = [
  { value: 0.5, label: "0,5", x: 156 },
  { value: 1, label: "1x", x: 231 },
  { value: 2.5, label: "2,5", x: 284 },
];
/** Left edge of each round filter button, and its size (public/offday/nhi/filter-*.svg). */
const PICKER: ReadonlyArray<readonly [number, number, number, number]> = [
  [77.9, 715.5, 64.1, 61.6],
  [154.9, 716.1, 61, 60.4],
  [230, 715.5, 64.4, 61.6],
  [303.3, 715.5, 61, 60.4],
];
const PHOTO = FRAMES.photo;
/** Size kept for the result, the profile and the recap: all enclosures have to fit in the browser's 5 MB. */
const KEPT_WIDTH = 840;

/**
 * Camera flow from Nhi's 2112.ai, artboards 1 to 3:
 *   1. capture: live camera, zoom 0,5 / 1x / 2,5, flip, shutter
 *   2. review : keep shooting, save a shot, tick to use it
 *   3. filter : four filters, dice, density slider, save, tick to finish
 */
export function PhotoStudio({ animalId, animalName, onCancel, onConfirm }: PhotoStudioProps) {
  const [step, setStep] = useState<StudioStep>("capture");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [shots, setShots] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [filterId, setFilterId] = useState<NhiFilterId>("flower");
  const [overlay, setOverlay] = useState<OverlayKind>("flower");
  const [density, setDensity] = useState(0.5);
  const [seed, setSeed] = useState(0);
  const [caption, setCaption] = useState("");
  const [timeText, setTimeText] = useState(() => formatTimeHHMM());
  const [preview, setPreview] = useState<{ src: string; filterId: NhiFilterId } | null>(null);
  const [camError, setCamError] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [hwZoomSupported, setHwZoomSupported] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const renderJobRef = useRef(0);
  const [camRetryKey, setCamRetryKey] = useState(0);
  const [person, setPerson] = useState<PersonMaskResult | null>(null);

  const photo = shots[activeIndex] ?? "";
  const animalNameVi = animalName.vi;
  const blocked = useCallback((nx: number, ny: number) => isOnPerson(person, nx, ny, 0.42), [person]);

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

  // Find the person once per chosen photo, so stickers can sit behind them.
  useEffect(() => {
    if (step !== "filter" || !photo) return;
    let alive = true;
    setPerson(null);
    void segmentPerson(photo).then((res) => {
      if (alive) setPerson(res);
    });
    return () => {
      alive = false;
    };
  }, [step, photo]);

  const render = useCallback(
    (width: number, quality?: number) => {
      const options: NhiRenderOptions = { filterId, overlay, animalId, animalNameVi, density, seed, caption, timeText, width, quality, person, blocked };
      return renderNhiFilter(photo, options);
    },
    [filterId, overlay, animalId, animalNameVi, density, seed, caption, timeText, person, blocked, photo]
  );

  // The sticker overlay is live SVG. The other filters are redrawn whenever a setting changes.
  useEffect(() => {
    const job = ++renderJobRef.current;
    if (step !== "filter" || !photo || filterId === "flower") return;
    const timer = window.setTimeout(() => {
      void render(840).then((src) => {
        if (renderJobRef.current === job) setPreview({ src, filterId });
      });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [step, photo, filterId, render]);

  const showToast = useCallback((msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote((cur) => (cur === msg ? null : cur)), 2200);
  }, []);

  const snapPhoto = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight || busy) return;
    setBusy(true);
    try {
      const c = document.createElement("canvas");
      // Same shape as the frame, so the photo is what the viewfinder showed.
      const targetRatio = PHOTO.w / PHOTO.h;
      let sw = v.videoWidth;
      let sh = v.videoHeight;
      if (sw / sh > targetRatio) sw = sh * targetRatio;
      else sh = sw / targetRatio;

      // Digital zoom when the camera has none.
      const digitalZoom = !hwZoomSupported && zoom > 1 ? zoom : 1;
      sw /= digitalZoom;
      sh /= digitalZoom;

      c.width = Math.round(sw);
      c.height = Math.round(sh);
      const ctx = c.getContext("2d");
      if (!ctx) return;
      if (facing === "user") {
        ctx.translate(c.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/jpeg", 0.92));
      const shot = blob ? await compressPhotoBlob(blob, 1480) : c.toDataURL("image/jpeg", 0.88);
      if (!shot) return;
      setShots((prev) => [...prev, shot]);
      setActiveIndex(shots.length);
      setTimeText(formatTimeHHMM());
      setStep("review");
    } finally {
      setBusy(false);
    }
  };

  /** Phones open the share sheet (save to Photos, Instagram, Zalo...). Other browsers download the file. */
  const save = async () => {
    if (!photo || busy) return;
    setBusy(true);
    try {
      const filtered = step === "filter";
      const outcome = await shareImage(filtered ? await render(1080) : photo, {
        title: animalNameVi,
        text: animalNameVi,
        filename: `offday-${animalId}-${filtered ? filterId : "raw"}.jpg`,
      });
      if (outcome === "downloaded") showToast("Đã tải ảnh về máy.");
    } finally {
      setBusy(false);
    }
  };

  const chooseFilter = (id: NhiFilterId) => {
    if (id === "flower") setOverlay("flower");
    if (pickerIdFor(filterId) !== id) setCaption("");
    setFilterId(id);
    setSeed(0);
  };

  const roll = () => {
    const next = rollFilter(filterId);
    setFilterId(next.filterId);
    setOverlay(next.overlay);
    setSeed(next.seed);
    setCaption("");
  };

  const confirm = async () => {
    if (!photo || busy) return;
    setBusy(true);
    try {
      onConfirm({ mode: filterId, dataUrl: await render(KEPT_WIDTH, 0.82) });
    } finally {
      setBusy(false);
    }
  };

  const cssZoom = !hwZoomSupported && zoom > 1 ? zoom : 1;
  const videoTransform = `scale(${facing === "user" ? -cssZoom : cssZoom}, ${cssZoom})`;
  const placeName = <p className="od-n-text" style={at(20, 703, 400)}>{`Chuồng ${animalNameVi.toLowerCase()}`}</p>;

  // The filtered picture keeps its own frame, fitted into the photo's place.
  const frame = frameFor(filterId);
  const fit = Math.min(1, PHOTO.h / frame.h);
  const fx = PHOTO.x + (PHOTO.w - frame.w * fit) / 2;
  const captionBox = CAPTION_BOX[filterId];

  return (
    <div className="od-n-dialog" role="dialog" aria-modal="true" aria-label="Chụp ảnh Offđây">
      <NhiStage label="Chụp ảnh">
        <div style={{ display: "contents" }} data-testid={`od-nhi-stage-${step}`}>
          {step === "capture" ? (
            <>
              <HandFrame>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="od-n-cover"
                  style={{ transform: videoTransform }}
                  onLoadedData={() => setCamReady(true)}
                />
                {!camReady ? (
                  <div className="od-n-empty">
                    <p>{camError ? "Cho phép dùng camera để chụp ảnh tại chuồng nhé!" : "Đang bật camera…"}</p>
                    {camError ? (
                      <button type="button" onClick={() => setCamRetryKey((k) => k + 1)}>
                        Bật lại camera
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </HandFrame>
              <div role="group" aria-label="Zoom camera">
                {ZOOMS.map((z) => (
                  <button
                    key={z.value}
                    type="button"
                    className={`od-n-zoom${camReady ? " on-video" : ""}${zoom === z.value ? " is-on" : ""}`}
                    style={at(z.x - 26, 628, 52, 44)}
                    aria-pressed={zoom === z.value}
                    onClick={() => setZoom(z.value)}
                  >
                    {z.label}
                  </button>
                ))}
              </div>
              {placeName}
              <HandButton art="close" x={72.3} y={780} w={38.5} h={44.2} hit={12} label="Đóng camera" onClick={onCancel} />
              <Shutter label="Chụp ảnh" onClick={() => void snapPhoto()} disabled={!camReady || busy} />
              <HandButton
                art="flip"
                x={320.2}
                y={784.7}
                w={48.2}
                h={44.2}
                hit={12}
                label="Lật camera trước sau"
                onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
              />
            </>
          ) : step === "review" ? (
            <>
              <HandFrame>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="od-n-cover" src={photo} alt={animalNameVi} />
              </HandFrame>
              <HandButton
                art="download"
                x={344.9}
                y={170.9}
                w={32}
                h={35.6}
                hit={10}
                className="on-photo"
                label="Lưu ảnh"
                testId="od-nhi-review-download"
                onClick={() => void save()}
              />
              {shots.length > 1 ? (
                <div className="od-n-strip" style={at(20, 692, 400, 62)} role="group" aria-label="Ảnh đã chụp">
                  {shots.map((src, i) => (
                    <button key={i} type="button" className={i === activeIndex ? "is-on" : ""} aria-pressed={i === activeIndex} aria-label={`Ảnh ${i + 1}`} onClick={() => setActiveIndex(i)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" />
                    </button>
                  ))}
                </div>
              ) : (
                placeName
              )}
              <HandButton art="close" x={72.3} y={780} w={38.5} h={44.2} hit={12} label="Đóng camera" onClick={onCancel} />
              <Shutter label="Chụp thêm ảnh" onClick={() => setStep("capture")} />
              <HandButton
                art="check"
                x={312.4}
                y={777.3}
                w={50.8}
                h={41.9}
                hit={12}
                label="Chọn ảnh này"
                testId="od-nhi-pick-photo"
                onClick={() => {
                  setPreview(null);
                  setStep("filter");
                }}
              />
            </>
          ) : (
            <>
              {filterId === "flower" || preview?.filterId !== filterId ? (
                <HandFrame testId="od-n-live">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="od-n-cover" src={photo} alt={animalNameVi} />
                  {filterId === "flower" ? (
                    <>
                      <StickerOverlay kind={overlay} density={density} seed={seed} blocked={blocked} />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {person ? <img className="od-n-cover od-n-fill" src={person.cutoutUrl} alt="" /> : null}
                    </>
                  ) : null}
                </HandFrame>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="od-n-art"
                  data-testid="od-photo-result"
                  src={preview.src}
                  alt={animalNameVi}
                  style={at(fx - FRAME_PAD * fit, PHOTO.y - FRAME_PAD * fit, (frame.w + FRAME_PAD * 2) * fit, (frame.h + FRAME_PAD * 2) * fit)}
                />
              )}
              {hasCaption(filterId) && captionBox ? (
                <TapText
                  key={filterId}
                  label="Sửa chữ trên ảnh"
                  value={caption}
                  placeholder={defaultCaptionFor(animalId, animalNameVi, filterId)}
                  maxLength={48}
                  fontSize={filterId === "split-caption" ? 16 : 18}
                  background={filterId === "split-caption" ? YELLOW : "#fff"}
                  style={at(fx + captionBox[0] * fit, PHOTO.y + captionBox[1] * fit, captionBox[2] * fit, captionBox[3] * fit)}
                  onCommit={setCaption}
                />
              ) : null}
              <HandButton
                art="dice"
                x={203.5}
                y={filterId === "polaroid" ? 602 : 640.5}
                w={33}
                h={31.9}
                hit={8}
                label="Đổi ngẫu nhiên"
                testId="od-nhi-random"
                onClick={roll}
              />
              <div role="group" aria-label="Chọn filter">
                {NHI_FILTERS.map((f, i) => {
                  const [x, y, w, h] = PICKER[i]!;
                  const active = pickerIdFor(filterId) === f.id;
                  return (
                    <span key={f.id}>
                      {active ? <Art name="ring" style={at(x + w / 2 - 36, y + h / 2 - 35.7, 71.9, 71.3)} /> : null}
                      <button
                        type="button"
                        className="od-n-btn"
                        style={at(x, y, w, h)}
                        aria-label={f.label}
                        aria-pressed={active}
                        data-testid={`od-nhi-filter-${f.id}`}
                        onClick={() => chooseFilter(f.id)}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/offday/nhi/${f.icon}.svg`} alt="" draggable={false} />
                      </button>
                    </span>
                  );
                })}
              </div>
              <HandButton art="download" x={50.5} y={813.5} w={32} h={35.6} hit={10} label="Lưu ảnh" testId="od-photo-save" onClick={() => void save()} disabled={busy} />
              <Art name="slider" style={at(113.8, 809.3, 213.6, 53.5)} />
              <Art name="slider-track" style={at(129.8, 826.6, 181.3, 19.3)} />
              <input
                type="range"
                className="od-n-range"
                style={at(120, 814, 201, 44)}
                min={0}
                max={1}
                step={0.05}
                value={density}
                aria-label="Nhiều hay ít hình vẽ"
                onChange={(event) => setDensity(Number(event.target.value))}
              />
              <HandButton art="check" x={355} y={818.5} w={43} h={35.5} hit={12} label="Xong" testId="od-nhi-confirm" onClick={() => void confirm()} disabled={busy} />
            </>
          )}
        </div>
        {note ? (
          <p className="od-n-toast" role="status">
            {note}
          </p>
        ) : null}
      </NhiStage>
    </div>
  );
}

function Shutter({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="od-n-btn od-n-shutter"
      style={at(169.5, 760.2, 103.6, 102.4)}
      aria-label={label}
      data-testid="od-nhi-shutter"
      onClick={onClick}
      disabled={disabled}
    >
      <Art name="shutter-outer" style={at(0, 0, 103.6, 102.4)} />
      <Art name="shutter-inner" style={at(9.4, 9.5, 86.5, 83.4)} />
    </button>
  );
}
