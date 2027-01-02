"use client";

import { useEffect, useRef, useState } from "react";
import { OFFDAY_MAP_IMAGE_SRC } from "@/variants/op2/features/offday/admin/schema";

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const TAP_SLOP_PX = 7;

type View = { tx: number; ty: number; scale: number };

export type IllustratedPin = {
  id: string;
  mapX: number;
  mapY: number;
  name: string;
  badge: string;
  kind: "anchor" | "enclosure";
  selected: boolean;
  complete: boolean;
};

type Point = { mapX: number; mapY: number };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Pan and zoom for the hand-drawn Thảo Cầm Viên map.
 * Pins are percentages of the image, matching demo-v5 cell centers.
 */
export function IllustratedMap({
  pins,
  ghost,
  you,
  others = [],
  tracks = [],
  youOutside = false,
  onYouDrop,
  youDragLabel,
  onTap,
  onPinMove,
  onPinSelect,
  gpsLabel,
  gpsDisabled,
  onGps,
  accuracyLabel,
  statusLabel,
  zoomInLabel,
  zoomOutLabel,
  fitLabel,
}: {
  pins: IllustratedPin[];
  ghost: Point | null;
  you: Point | null;
  /** Other phones on the live channel. */
  others?: Array<Point & { id: string; name: string; trail?: Point[]; outside?: boolean }>;
  /** Your GPS fell outside the drawing and is shown pinned to the edge. */
  youOutside?: boolean;
  /** Drag "you" to where you really stand: the page turns that into a calibration anchor. */
  onYouDrop?: (point: Point) => void;
  youDragLabel?: string;
  /** Saved tracklogs drawn under everything (admin "Tracklog" view). */
  tracks?: Array<{ id: string; color: string; points: Point[] }>;
  onTap: (point: Point) => void;
  onPinMove: (id: string, point: Point) => void;
  onPinSelect: (id: string) => void;
  gpsLabel: string;
  gpsDisabled: boolean;
  onGps: () => void;
  accuracyLabel: string | null;
  statusLabel: string;
  zoomInLabel: string;
  zoomOutLabel: string;
  fitLabel: string;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const viewRef = useRef<View>({ tx: 0, ty: 0, scale: 1 });
  const touchedRef = useRef(false);
  const [view, setView] = useState<View>(viewRef.current);
  const [fitWidth, setFitWidth] = useState(320);
  const [youDrag, setYouDrag] = useState<Point | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    moved: boolean;
    startX: number;
    startY: number;
    origin: View;
    pinch: number | null;
  } | null>(null);

  function setViewBoth(next: View) {
    viewRef.current = next;
    setView(next);
  }

  function fit() {
    const viewport = viewportRef.current;
    const image = imageRef.current;
    if (!viewport || !image?.naturalWidth || !image.naturalHeight) return;
    const ratio = image.naturalWidth / image.naturalHeight;
    const containW = Math.max(120, Math.min(viewport.clientWidth, viewport.clientHeight * ratio));
    const containH = containW / ratio;
    setFitWidth(containW);
    setViewBoth({
      scale: 1,
      tx: (viewport.clientWidth - containW) / 2,
      ty: (viewport.clientHeight - containH) / 2,
    });
  }

  function zoomAt(clientX: number, clientY: number, factor: number) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const current = viewRef.current;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const localX = (px - current.tx) / current.scale;
    const localY = (py - current.ty) / current.scale;
    const scale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
    setViewBoth({
      scale,
      tx: px - localX * scale,
      ty: py - localY * scale,
    });
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(() => {
      if (!touchedRef.current) fit();
    });
    observer.observe(viewport);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      touchedRef.current = true;
      zoomAt(event.clientX, event.clientY, event.deltaY < 0 ? 1.12 : 1 / 1.12);
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      viewport.removeEventListener("wheel", onWheel);
    };
    // fit and zoomAt read refs; the listener is bound once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function percentFromClient(clientX: number, clientY: number): Point | null {
    const image = imageRef.current;
    if (!image) return null;
    const rect = image.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    return {
      mapX: clamp(((clientX - rect.left) / rect.width) * 100, 0, 100),
      mapY: clamp(((clientY - rect.top) / rect.height) * 100, 0, 100),
    };
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("[data-pin], [data-map-control]")) return;
    if (event.button !== 0) return;
    touchedRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const pinch = pinchDistance();
    gesture.current = {
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      origin: viewRef.current,
      pinch,
    };
  }

  function pinchDistance() {
    const points = [...pointers.current.values()];
    if (points.length < 2) return null;
    const [first, second] = points;
    if (!first || !second) return null;
    return Math.hypot(second.x - first.x, second.y - first.y);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const current = gesture.current;
    if (!current) return;
    const distance = pinchDistance();
    if (distance && current.pinch) {
      current.moved = true;
      const [first, second] = [...pointers.current.values()];
      if (!first || !second) return;
      zoomAt((first.x + second.x) / 2, (first.y + second.y) / 2, distance / current.pinch);
      current.pinch = distance;
      current.origin = viewRef.current;
      return;
    }
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (Math.hypot(dx, dy) > TAP_SLOP_PX) current.moved = true;
    setViewBoth({
      scale: current.origin.scale,
      tx: current.origin.tx + dx,
      ty: current.origin.ty + dy,
    });
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
    else if (current) current.pinch = pinchDistance();
    if (!current || current.moved || pointers.current.size > 0) return;
    const point = percentFromClient(event.clientX, event.clientY);
    if (point) onTap(point);
  }

  function onPinPointerDown(event: React.PointerEvent<HTMLButtonElement>, id: string) {
    event.stopPropagation();
    touchedRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    onPinSelect(id);
    (event.currentTarget as HTMLButtonElement).dataset.dragging = "1";
  }

  function onPinPointerMove(event: React.PointerEvent<HTMLButtonElement>, id: string) {
    if (event.currentTarget.dataset.dragging !== "1") return;
    const point = percentFromClient(event.clientX, event.clientY);
    if (point) onPinMove(id, point);
  }

  function onPinPointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    delete event.currentTarget.dataset.dragging;
  }

  return (
    <div
      ref={viewportRef}
      data-testid="offday-map"
      role="application"
      aria-label={statusLabel}
      className="relative h-full w-full overflow-hidden bg-white touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        className="relative"
        style={{
          width: fitWidth,
          transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`,
          transformOrigin: "0 0",
        }}
      >
        {/* The illustrated map is a local asset that must scale with pan and zoom. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imageRef}
          src={OFFDAY_MAP_IMAGE_SRC}
          alt="Illustrated map of Thảo Cầm Viên"
          draggable={false}
          onLoad={fit}
          className="block h-auto w-full select-none"
        />
        {ghost ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-10 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#111]"
            style={{ left: `${ghost.mapX}%`, top: `${ghost.mapY}%` }}
          />
        ) : null}
        {you && onYouDrop ? (
          <button
            type="button"
            data-testid="offday-you"
            aria-label={youDragLabel}
            title={youDragLabel}
            onPointerDown={(event) => {
              event.stopPropagation();
              touchedRef.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              setYouDrag({ mapX: you.mapX, mapY: you.mapY });
            }}
            onPointerMove={(event) => {
              if (!youDrag) return;
              const point = percentFromClient(event.clientX, event.clientY);
              if (point) setYouDrag(point);
            }}
            onPointerUp={() => {
              const dropped = youDrag;
              setYouDrag(null);
              if (dropped && Math.hypot(dropped.mapX - you.mapX, dropped.mapY - you.mapY) > 0.3) onYouDrop(dropped);
            }}
            className="absolute z-40 flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center"
            style={{ left: `${(youDrag ?? you).mapX}%`, top: `${(youDrag ?? you).mapY}%` }}
          >
            <span
              className={`h-5 w-5 rounded-full border-[2px] border-[#111] ${youOutside ? "animate-pulse bg-[#ff8787]" : "bg-[#fff3a6]"}`}
            />
            {youOutside || youDrag ? (
              <span className="absolute top-full mt-0.5 whitespace-nowrap rounded-full border-[1.5px] border-[#111] bg-white px-2 py-0.5 text-[11px] font-semibold">
                {youDragLabel}
              </span>
            ) : null}
          </button>
        ) : you ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-30 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[#111] bg-[#fff3a6]"
            style={{ left: `${you.mapX}%`, top: `${you.mapY}%` }}
          />
        ) : null}
        {tracks.length ? (
          <svg
            aria-hidden="true"
            data-testid="offday-tracklogs"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            {tracks.map((track) => (
              <polyline
                key={track.id}
                points={track.points.map((p) => `${p.mapX.toFixed(2)},${p.mapY.toFixed(2)}`).join(" ")}
                fill="none"
                stroke={track.color}
                strokeOpacity={0.6}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        ) : null}
        {others.some((other) => (other.trail?.length ?? 0) > 1) ? (
          <svg
            aria-hidden="true"
            data-testid="offday-peer-trails"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            {others.map((other) =>
              (other.trail?.length ?? 0) > 1 ? (
                <polyline
                  key={other.id}
                  points={other.trail!.map((p) => `${p.mapX.toFixed(2)},${p.mapY.toFixed(2)}`).join(" ")}
                  fill="none"
                  stroke="#e8590c"
                  strokeOpacity={0.55}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null
            )}
          </svg>
        ) : null}
        {others.map((other) => (
          <span
            key={other.id}
            aria-label={other.name}
            title={other.name}
            className="pointer-events-none absolute z-30 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: `${other.mapX}%`, top: `${other.mapY}%` }}
          >
            <span
              className={`grid h-6 w-6 place-items-center rounded-full border-2 bg-[#e8590c] text-[11px] font-bold text-white shadow ${other.outside ? "border-dashed border-[#111] opacity-70" : "border-white"}`}
            >
              {other.name.trim().charAt(0).toUpperCase() || "?"}
            </span>
            <span className="mt-0.5 max-w-24 truncate rounded bg-white/90 px-1 text-[11px] font-semibold">{other.name}</span>
          </span>
        ))}
        {pins.map((pin) => (
          <button
            key={pin.id}
            type="button"
            data-pin={pin.id}
            data-testid={`pin-${pin.id}`}
            aria-pressed={pin.selected}
            aria-label={pin.name}
            onPointerDown={(event) => onPinPointerDown(event, pin.id)}
            onPointerMove={(event) => onPinPointerMove(event, pin.id)}
            onPointerUp={onPinPointerUp}
            className={`absolute z-20 flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center ${pin.selected ? "z-40" : ""}`}
            style={{ left: `${pin.mapX}%`, top: `${pin.mapY}%` }}
          >
            <span
              className={`grid h-8 w-8 place-items-center rounded-full border-[1.5px] border-[#111] text-[15px] leading-none ${
                pin.selected ? "bg-[#fff3a6] shadow-[2px_2px_0_#111]" : "bg-white"
              } ${pin.complete ? "" : "border-dashed"} ${pin.kind === "anchor" ? "rounded-md font-gouache text-[13px] font-bold" : ""}`}
            >
              {pin.badge}
            </span>
            {pin.selected ? (
              <span className="absolute top-full mt-1 max-w-28 truncate rounded-full border-[1.5px] border-[#111] bg-white px-2 py-0.5 text-[11px] font-semibold">
                {pin.name}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <p className="pointer-events-none absolute left-3 top-3 max-w-[70%] rounded-full border-[1.5px] border-[#111] bg-white px-3 py-1 text-[12px] font-semibold">
        {statusLabel}
      </p>
      {accuracyLabel ? (
        <p
          data-testid="offday-accuracy"
          className="pointer-events-none absolute bottom-16 left-3 rounded-full border-[1.5px] border-[#111] bg-[#fff3a6] px-3 py-1 text-[13px] font-semibold"
        >
          {accuracyLabel}
        </p>
      ) : null}
      <button
        type="button"
        data-map-control="gps"
        data-testid="offday-gps"
        disabled={gpsDisabled}
        onClick={onGps}
        className="absolute bottom-3 left-3 min-h-11 rounded-full border-[1.5px] border-[#111] bg-[#fff3a6] px-4 text-[15px] font-bold text-[#111] shadow-[2px_2px_0_#111] active:translate-x-px active:translate-y-px active:shadow-[1px_1px_0_#111] disabled:opacity-50"
      >
        {gpsLabel}
      </button>
      <div className="absolute bottom-3 right-3 flex flex-col gap-2">
        <button type="button" data-map-control="zoom-in" aria-label={zoomInLabel} onClick={() => { touchedRef.current = true; zoomAt(centerX(), centerY(), 1.25); }} className={zoomClass}>
          +
        </button>
        <button type="button" data-map-control="zoom-out" aria-label={zoomOutLabel} onClick={() => { touchedRef.current = true; zoomAt(centerX(), centerY(), 0.8); }} className={zoomClass}>
          −
        </button>
        <button type="button" data-map-control="fit" aria-label={fitLabel} onClick={() => { touchedRef.current = false; fit(); }} className={zoomClass}>
          ⌂
        </button>
      </div>
    </div>
  );

  function centerX() {
    const rect = viewportRef.current?.getBoundingClientRect();
    return (rect?.left ?? 0) + (rect?.width ?? 0) / 2;
  }
  function centerY() {
    const rect = viewportRef.current?.getBoundingClientRect();
    return (rect?.top ?? 0) + (rect?.height ?? 0) / 2;
  }
}

const zoomClass =
  "grid h-11 w-11 place-items-center rounded-full border-[1.5px] border-[#111] bg-white text-[20px] font-bold text-[#111]";
