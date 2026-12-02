"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ANIMALS, getAnimal } from "@/data/offday/animals";
import { isBlankDrawing } from "@/lib/offday/drawing";
import { ADMIN_MAP_STORAGE_KEY } from "@/features/offday/admin/schema";
import { latLngToPercent, loadAdminMap, type AdminMapData } from "@/lib/offday/calibration";
import { cellPosition, enclosurePadPath, MAP_IMAGE, pickMotion } from "@/lib/offday/map";
import {
  animalForTag,
  buildTurnSteps,
  defaultTag,
  drawRoute,
  nearestNodeId,
  nearestUndrawn,
  nodePos,
  ROUTE_GREEN,
  routeBetween,
  STEP_METERS,
  walkMinutes,
  type RouteResult,
} from "@/lib/offday/route";
import type { OffdayState } from "@/lib/offday/state";
import { DOODLE_SRC } from "@/lib/offday/story";
import type { MapPoint } from "@/data/offday/path-graph";
import type { LocalizedText } from "@/types/domain";
import { useExplorer } from "@/context/explorer-context";
import { readNfcTag, webNfcSupported } from "./nfc";
import { useGeolocation, useHeading } from "./use-sensors";

export type MapBoot = { id: string; sheet: "directions" | "arrival" };

interface PersonalMapProps {
  state: OffdayState;
  t: (text: LocalizedText) => string;
  onScan: () => void;
  onCollection: () => void;
  onDraw: (animalId: string) => void;
  onVisited?: (animalId: string) => void;
  onFinish?: () => void;
  /** Open directions or the arrival sheet after a story page. */
  boot?: MapBoot | null;
  onBootConsumed?: () => void;
  /** Full-screen story before directions or the arrival check. */
  onStory?: (kind: "directions" | "arrival", animalId: string) => void;
}

type Sheet = "none" | "list" | "directions" | "arrival";
type View = { scale: number; x: number; y: number };

export function PersonalMap({ state, t, onScan, onCollection, onDraw, onVisited, onFinish, boot, onBootConsumed, onStory }: PersonalMapProps) {
  const { locale } = useExplorer();
  const { fix, status: geoStatus } = useGeolocation();
  const { heading, needsGesture, denied: compassDenied, request } = useHeading();
  const [admin, setAdmin] = useState<AdminMapData>({ affine: null, pins: {} });
  const [sheet, setSheet] = useState<Sheet>("none");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [originId, setOriginId] = useState("cong-a");
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [sim, setSim] = useState<(MapPoint & { heading: number }) | null>(null);
  const [stepCursor, setStepCursor] = useState(0);
  const [tagInput, setTagInput] = useState("");
  const [tagError, setTagError] = useState("");
  const [nfcBusy, setNfcBusy] = useState(false);
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });

  const frameRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef(view);
  const dragRef = useRef<{ id: number; x: number; y: number; ox: number; oy: number } | null>(null);
  const gpsNode = useRef<string | null>(null);
  viewRef.current = view;

  const nfcById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const pin of Object.values(admin.pins)) if (pin.nfc) map[pin.id] = pin.nfc;
    return map;
  }, [admin.pins]);

  const gpsOnMap = useMemo(() => {
    if (!admin.affine || !fix) return null;
    const point = latLngToPercent(admin.affine, fix.lat, fix.lng);
    if (point.x < -8 || point.x > 108 || point.y < -8 || point.y > 108) return null;
    return point;
  }, [admin.affine, fix]);

  useEffect(() => {
    setAdmin(loadAdminMap());
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === ADMIN_MAP_STORAGE_KEY) setAdmin(loadAdminMap());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function clamp(next: View): View {
    const frame = frameRef.current;
    if (!frame) return next;
    const width = frame.clientWidth;
    const height = frame.clientHeight;
    const scale = Math.max(1, Math.min(2.8, next.scale));
    const scaledW = width * scale;
    const scaledH = height * scale;
    const x = scaledW <= width + 0.5 ? (width - scaledW) / 2 : Math.max(width - scaledW, Math.min(0, next.x));
    const y = scaledH <= height + 0.5 ? (height - scaledH) / 2 : Math.max(height - scaledH, Math.min(0, next.y));
    return { scale, x, y };
  }

  function commitView(next: View) {
    const clamped = clamp(next);
    viewRef.current = clamped;
    setView(clamped);
  }

  function zoomBy(factor: number) {
    const frame = frameRef.current;
    if (!frame) return;
    const prev = viewRef.current;
    const cx = frame.clientWidth / 2;
    const cy = frame.clientHeight / 2;
    const scale = Math.max(1, Math.min(2.8, prev.scale * factor));
    const k = scale / prev.scale;
    commitView({ scale, x: cx - (cx - prev.x) * k, y: cy - (cy - prev.y) * k });
  }

  const count = state.order.filter((id) => state.drawings[id]).length;
  const standId = state.order.at(-1) ?? "cong-a";
  const suggestion = useMemo(() => {
    const from = gpsOnMap ? nearestNodeId(gpsOnMap) ?? standId : standId;
    return nearestUndrawn(from, state.drawings);
  }, [gpsOnMap, standId, state.drawings]);

  function openDirections(id: string, mode: Sheet = "directions") {
    const animal = getAnimal(id);
    if (!animal) return;
    const origin = state.order.filter((item) => item !== id).at(-1) ?? "cong-a";
    const from = gpsOnMap ? nearestNodeId(gpsOnMap) ?? origin : origin;
    const next = routeBetween(from, id);
    setOriginId(origin);
    setTargetId(id);
    setRoute(next);
    setStepsOpen(false);
    setNavigating(false);
    setSim(null);
    setTagError("");
    setSheet(mode);
  }

  function goDraw(id: string) {
    onVisited?.(id);
    onDraw(id);
  }

  function requestDirections(id: string) {
    if (onStory) onStory("directions", id);
    else openDirections(id);
  }

  const bootKey = boot ? `${boot.sheet}:${boot.id}` : "";
  useEffect(() => {
    if (!boot) return;
    openDirections(boot.id, boot.sheet);
    onBootConsumed?.();
    // bootKey is the only trigger; openDirections reads the latest map state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootKey]);

  useEffect(() => {
    if (sheet !== "directions" || !targetId || !gpsOnMap || navigating) return;
    const node = nearestNodeId(gpsOnMap);
    if (!node || node === gpsNode.current) return;
    gpsNode.current = node;
    setRoute(routeBetween(node, targetId));
  }, [gpsOnMap, sheet, targetId, navigating]);

  useEffect(() => {
    if (!navigating || gpsOnMap || !route || !targetId) return;
    const drawn = drawRoute(route.path, originId, targetId);
    const points = drawn?.points ?? [];
    if (points.length < 2) return;
    let index = 0;
    let along = 0;
    const steps = buildTurnSteps(route.path, route.dist, locale);
    const timer = window.setInterval(() => {
      along += 0.045;
      if (along >= 1) {
        along = 0;
        index += 1;
        setStepCursor(Math.min(index, Math.max(0, steps.length - 1)));
        if (index >= points.length - 1) {
          window.clearInterval(timer);
          setNavigating(false);
          setSim(null);
          setSheet("arrival");
          return;
        }
      }
      const a = points[index];
      const b = points[index + 1];
      if (!a || !b) return;
      setSim({
        x: a.x + (b.x - a.x) * along,
        y: a.y + (b.y - a.y) * along,
        heading: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90,
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [navigating, gpsOnMap, route, originId, targetId, locale]);

  useEffect(() => {
    if (!navigating || !gpsOnMap || !targetId) return;
    const animal = getAnimal(targetId);
    if (!animal) return;
    const cell = cellPosition(animal);
    if (Math.hypot(gpsOnMap.x - cell.x, gpsOnMap.y - cell.y) < 2.5) {
      setNavigating(false);
      setSheet("arrival");
    }
  }, [navigating, gpsOnMap, targetId]);

  const target = targetId ? getAnimal(targetId) : undefined;
  const drawing = route && target ? drawRoute(route.path, originId, target.id) : null;
  const steps = route ? buildTurnSteps(route.path, route.dist, locale) : [];
  const you = sim ?? gpsOnMap ?? nodePos(standId);
  const arrow = heading ?? sim?.heading ?? null;
  const showRoute = Boolean(drawing && (sheet === "directions" || sheet === "arrival" || navigating));

  const locationNote =
    geoStatus === "denied" || geoStatus === "unavailable"
      ? t({ en: "Location is off. The blue dot follows the path.", vi: "Đã tắt vị trí. Chấm xanh đi theo lối." })
      : geoStatus === "live" && !admin.affine
        ? t({
            en: "Location is on, but the map is not calibrated, so the dot follows the path.",
            vi: "Đã có vị trí, nhưng bản đồ chưa hiệu chỉnh, nên chấm đi theo lối.",
          })
        : "";

  async function onArrive() {
    if (!target) return;
    if (!webNfcSupported()) {
      goDraw(target.id);
      return;
    }
    setNfcBusy(true);
    setTagError("");
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 20000);
    try {
      const text = await readNfcTag(ctrl.signal);
      const found = animalForTag(text, nfcById);
      if (!found) {
        setTagError(t({ en: "That code is not a stop here.", vi: "Mã này không thuộc chuồng nào." }));
        return;
      }
      goDraw(found.id);
    } catch {
      setTagError(t({ en: "Could not read the tag. Type the code.", vi: "Không đọc được thẻ. Nhập mã giúp." }));
    } finally {
      window.clearTimeout(timer);
      setNfcBusy(false);
    }
  }

  function submitTag() {
    const found = animalForTag(tagInput, nfcById);
    if (!found) {
      setTagError(t({ en: "That code is not a stop here.", vi: "Mã này không thuộc chuồng nào." }));
      return;
    }
    goDraw(found.id);
  }

  return (
    <section className="od-screen od-map-screen" aria-labelledby="od-map-title">
      <div className="od-map-head">
        <h1 id="od-map-title" className="od-h1">{t({ en: "Your map", vi: "Bản đồ của bạn" })}</h1>
        <span className="od-pill" aria-label={t({ en: `${count} of ${ANIMALS.length} drawn`, vi: `Đã vẽ ${count} / ${ANIMALS.length}` })}>
          {count} / {ANIMALS.length}
        </span>
      </div>

      {navigating && (
        <div className="od-nav-banner" role="status">
          <strong>{steps[stepCursor] ?? t({ en: "Follow the green path", vi: "Đi theo lối màu xanh" })}</strong>
          <span>{t({ en: "Walking to", vi: "Đang dẫn tới" })} {target ? t(target.short) : ""}</span>
        </div>
      )}

      <button
        type="button"
        className="od-suggest"
        disabled={!suggestion}
        onClick={() => suggestion && requestDirections(suggestion.animal.id)}
      >
        <span className="od-pin" aria-hidden />
        <span>
          <span className="od-suggest-label">{t({ en: "Nearest stop", vi: "Gợi ý gần nhất" })}</span>
          <span className="od-suggest-text">
            {suggestion
              ? `${suggestion.animal.emoji} ${t(suggestion.animal.short)} · ${Math.round(suggestion.route.dist)} m`
              : count >= ANIMALS.length
                ? t({ en: `You drew all ${ANIMALS.length} enclosures`, vi: `Bạn đã vẽ đủ ${ANIMALS.length} chuồng` })
                : t({ en: "Tap an enclosure for directions", vi: "Chạm ô chuồng để chỉ đường" })}
          </span>
        </span>
      </button>

      <div className="od-map-wrap">
        <div
          ref={frameRef}
          className="od-map-frame"
          onPointerDown={(event) => {
            if ((event.target as HTMLElement).closest("button")) return;
            dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, ox: viewRef.current.x, oy: viewRef.current.y };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const drag = dragRef.current;
            if (!drag || drag.id !== event.pointerId) return;
            commitView({ ...viewRef.current, x: drag.ox + (event.clientX - drag.x), y: drag.oy + (event.clientY - drag.y) });
          }}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onWheel={(event) => {
            event.preventDefault();
            zoomBy(event.deltaY < 0 ? 1.12 : 0.9);
          }}
        >
          <div className="od-map-world" data-testid="od-map" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="od-map-bg" src={MAP_IMAGE} alt={t({ en: "Illustrated map of Saigon Zoo", vi: "Bản đồ minh họa Thảo Cầm Viên" })} draggable={false} />
            {showRoute && drawing && (
              <svg className="od-route" viewBox="0 0 100 100" preserveAspectRatio="none">
                {drawing.stubs.map((stub) => (
                  <path key={`${stub.x1}-${stub.y1}`} d={`M${stub.x1.toFixed(2)} ${stub.y1.toFixed(2)} L${stub.x2.toFixed(2)} ${stub.y2.toFixed(2)}`} fill="none" stroke={ROUTE_GREEN} strokeWidth="0.42" strokeDasharray="0.55 0.85" strokeLinecap="round" />
                ))}
                <path d={drawing.d} fill="none" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d={drawing.d} fill="none" stroke={ROUTE_GREEN} strokeWidth="0.72" strokeLinecap="round" strokeLinejoin="round" />
                {drawing.chevrons.map((chevron) => (
                  <polygon key={`${chevron.x.toFixed(2)}-${chevron.y.toFixed(2)}`} points="-0.55,-0.45 0.7,0 -0.55,0.45" fill="#fff" transform={`translate(${chevron.x} ${chevron.y}) rotate(${chevron.ang})`} />
                ))}
              </svg>
            )}
            {ANIMALS.map((animal, index) => {
              const stored = state.drawings[animal.id];
              const ink = Boolean(stored && !isBlankDrawing(stored.dataUrl));
              const pos = cellPosition(animal);
              const dim = showRoute && animal.id !== targetId && animal.id !== originId;
              return (
                <button
                  key={animal.id}
                  type="button"
                  className={`od-cellbox${stored ? " drawn" : ""}${dim ? " is-dim" : ""}${animal.placeholder ? " is-placeholder" : ""}`}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%`, ["--rot" as string]: `${(index * 23) % 13 - 6}deg` }}
                  data-cell={animal.id}
                  aria-label={t(animal.name)}
                  onClick={() => requestDirections(animal.id)}
                >
                  <svg className="pad" viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden>
                    <path d={enclosurePadPath(index * 3 + 1)} className={stored ? `pad-drawn${index % 2 ? " mint" : ""}` : "pad-empty"} />
                  </svg>
                  {ink ? (
                    <div className="inner">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={stored!.dataUrl} alt={t(animal.name)} className={`od-m-${pickMotion(animal.id)}`} />
                    </div>
                  ) : DOODLE_SRC[animal.id] ? (
                    <div className="inner is-ghost">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={DOODLE_SRC[animal.id]} alt="" />
                    </div>
                  ) : null}
                  <span className="tag">{t(animal.short)}{animal.placeholder ? ` · ${t({ en: "Placeholder", vi: "Chỗ tạm" })}` : ""}</span>
                </button>
              );
            })}
            {target && showRoute && <span className="od-dest" style={{ left: `${target.cell.x}%`, top: `${target.cell.y}%` }} aria-hidden />}
            {you && (
              <span className="od-you" style={{ left: `${you.x}%`, top: `${you.y}%` }} aria-hidden>
                {arrow != null && <span className="od-cone" style={{ ["--heading" as string]: `${arrow}deg` }} />}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="od-zoom">
        <button type="button" aria-label={t({ en: "Zoom out", vi: "Thu nhỏ" })} onClick={() => zoomBy(1 / 1.25)}>−</button>
        <button type="button" aria-label={t({ en: "Zoom in", vi: "Phóng to" })} onClick={() => zoomBy(1.25)}>+</button>
        <button type="button" aria-label={t({ en: "Whole map", vi: "Toàn cảnh" })} onClick={() => commitView({ scale: 1, x: 0, y: 0 })}>⌂</button>
      </div>
      <p className="od-map-credit">{t({ en: "Paths referenced from OSM · © OpenStreetMap contributors", vi: "Lối đi tham khảo OSM · © OpenStreetMap contributors" })}</p>
      {locationNote && <p className="od-note">{locationNote}</p>}
      {compassDenied && <p className="od-note">{t({ en: "Compass is off.", vi: "La bàn đang tắt." })}</p>}
      {needsGesture && (
        <button type="button" className="od-btn block" onClick={() => void request()}>
          {t({ en: "Allow compass", vi: "Cho phép la bàn" })}
        </button>
      )}

      {sheet === "none" && !navigating && (
        <div className="od-map-actions">
          <button type="button" className="od-round accent" onClick={() => setSheet("list")}>
            <span className="disc" aria-hidden>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round"><circle cx="7" cy="9" r="1.6" /><circle cx="12" cy="6.5" r="1.6" /><circle cx="17" cy="9" r="1.6" /><path d="M8 17c0-2.8 1.8-5 4-5s4 2.2 4 5c0 1.6-1.6 2-4 2s-4-.4-4-2z" /></svg>
            </span>
            {t({ en: "Animal list", vi: "Danh sách con vật" })}
          </button>
          <button type="button" className="od-round" onClick={onScan}>
            <span className="disc" aria-hidden>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round"><path d="M6 8.5a8 8 0 0 1 0 7M9.5 6.5a12 12 0 0 1 0 11M13 4.5a16 16 0 0 1 0 15" /></svg>
            </span>
            {t({ en: "Scan NFC", vi: "Quét NFC" })}
          </button>
          <button type="button" className="od-round" onClick={onCollection} disabled={count === 0}>
            <span className="disc" aria-hidden>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.8" strokeLinejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
            </span>
            {t({ en: "Collection", vi: "Bộ sưu tập" })}
          </button>
          <button type="button" className="od-round" disabled={count === 0} onClick={() => onFinish?.()}>
            <span className="disc" aria-hidden>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 21V4" /><path d="M6 4h11l-2.5 4L17 12H6" /></svg>
            </span>
            {t({ en: "Finish the walk", vi: "Hoàn thành hành trình" })}
          </button>
        </div>
      )}

      {sheet === "list" && (
        <>
          <button type="button" className="od-scrim" aria-label={t({ en: "Close", vi: "Đóng" })} onClick={() => setSheet("none")} />
          <div className="od-sheet" role="dialog" aria-label={t({ en: "Animal list", vi: "Danh sách con vật" })}>
            <div className="od-sheet-head">
              <h2 className="od-h2">{t({ en: "Animal list", vi: "Danh sách con vật" })}</h2>
              <button type="button" className="od-x" aria-label={t({ en: "Close", vi: "Đóng" })} onClick={() => setSheet("none")}>✕</button>
            </div>
            <p className="od-sub">{t({ en: "Pick an animal for directions. Draw once you arrive and scan the tag.", vi: "Chọn con vật để xem chỉ đường. Vẽ khi đã tới nơi và quét NFC." })}</p>
            <div className="od-rows">
              {ANIMALS.map((animal) => {
                const done = Boolean(state.drawings[animal.id] && !isBlankDrawing(state.drawings[animal.id]?.dataUrl ?? ""));
                const here = animal.id === standId;
                const leg = here ? null : routeBetween(standId, animal.id);
                return (
                  <button key={animal.id} type="button" className={`od-row${done ? " done" : ""}`} onClick={() => requestDirections(animal.id)}>
                    <span className="thumb">{done ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={state.drawings[animal.id]?.dataUrl} alt="" />
                    ) : DOODLE_SRC[animal.id] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="od-doodle" src={DOODLE_SRC[animal.id]} alt="" />
                    ) : animal.emoji}</span>
                    <span className="meta">
                      <strong>{t(animal.name)}</strong>
                      <em>{done ? t({ en: "Drawn", vi: "Đã vẽ" }) : animal.placeholder ? t({ en: "Placeholder pin", vi: "Chỗ tạm" }) : state.visited[animal.id] ? t({ en: "Visited", vi: "Đã ghé" }) : t({ en: "Not yet", vi: "Chưa vẽ" })}</em>
                    </span>
                    <span className="dist">{here ? t({ en: "You are here", vi: "Đang ở đây" }) : leg ? `~${Math.round(leg.dist)} m` : "—"}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {(sheet === "directions" || sheet === "arrival") && target && (
        <div className="od-sheet" role="dialog" aria-label={t(target.name)}>
          <div className="od-sheet-head">
            <h2 className="od-h2">{t(target.short)}</h2>
            <button
              type="button"
              className="od-x"
              aria-label={t({ en: "Close", vi: "Đóng" })}
              onClick={() => {
                setSheet("none");
                setNavigating(false);
                setSim(null);
                setRoute(null);
              }}
            >
              ✕
            </button>
          </div>
          {sheet === "arrival" ? (
            <p className="od-eta">{t({ en: "You're here", vi: "Đã tới nơi" })} · <span>{t({ en: "Scan the tag to draw", vi: "Quét NFC để vẽ" })}</span></p>
          ) : (
            <p className="od-eta">{route ? t({ en: `${walkMinutes(route.dist)} min`, vi: `${walkMinutes(route.dist)} phút` }) : "—"} · <span>{route ? `${Math.round(route.dist)} m` : t({ en: "No path to this stop", vi: "Không tìm được đường" })}</span></p>
          )}
          {sheet === "directions" && route && (
            <>
              <button type="button" className="od-steps-toggle" aria-expanded={stepsOpen} onClick={() => setStepsOpen((open) => !open)}>
                {t({ en: "Step by step", vi: "Chi tiết chỉ đường" })} {stepsOpen ? "▴" : "▾"}
              </button>
              {stepsOpen && (
                <ol className="od-steps">
                  {steps.map((step, index) => (
                    <li key={step}><span>{["↑", "↰", "↱", "↵"][index] ?? "↑"}</span>{step}</li>
                  ))}
                  <li><span>↑</span>{t({ en: `${Math.round(route.dist / STEP_METERS)} steps`, vi: `${Math.round(route.dist / STEP_METERS)} bước` })}</li>
                </ol>
              )}
              <div className="od-pair">
                <button type="button" className="od-btn dark" onClick={() => { setStepCursor(0); setNavigating(true); setSheet("none"); }}>
                  {t({ en: "Start", vi: "Bắt đầu" })}
                </button>
                <button type="button" className="od-btn" onClick={() => (target && onStory ? onStory("arrival", target.id) : setSheet("arrival"))}>{t({ en: "Scan NFC", vi: "Quét NFC" })}</button>
              </div>
            </>
          )}
          {sheet === "arrival" && (
            <div className="od-stack">
              <p className="od-sub">
                {t({
                  en: `Without Web NFC, type the animal id, or open /offday?tag=${defaultTag(target.id)}.`,
                  vi: `Máy không có Web NFC thì nhập mã, hoặc mở /offday?tag=${defaultTag(target.id)}.`,
                })}
              </p>
              <form className="od-tag-form" onSubmit={(event) => { event.preventDefault(); submitTag(); }}>
                <input value={tagInput} onChange={(event) => setTagInput(event.target.value)} aria-label={t({ en: "Code on the tag", vi: "Mã trên thẻ" })} placeholder={defaultTag(target.id)} autoCapitalize="none" autoCorrect="off" />
                <button type="submit" className="od-btn">{t({ en: "Scan NFC", vi: "Quét NFC" })}</button>
              </form>
              {tagError && <p className="od-error">{tagError}</p>}
              {nfcBusy && <p className="od-note">{t({ en: "Hold the tag near the phone.", vi: "Đưa thẻ lại gần máy." })}</p>}
              <button type="button" className="od-btn accent block" onClick={() => void onArrive()}>
                {t({ en: "I'm here — scan NFC", vi: "Đã tới nơi – quét NFC" })}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
