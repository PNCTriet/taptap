"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ANIMALS, getAnimal } from "@/data/offday/animals";
import { isBlankDrawing } from "@/lib/offday/drawing";
import { ADMIN_MAP_STORAGE_KEY } from "@/features/offday/admin/schema";
import { latLngToPercent, loadAdminMap, type AdminMapData } from "@/lib/offday/calibration";
import { cellPosition, MAP_IMAGE, MAP_ASPECT, pickMotion } from "@/lib/offday/map";
import {
  animalForTag,
  buildTurnSteps,
  defaultTag,
  drawRoute,
  nearestNodeId,
  nearestUndrawn,
  nodePos,
  routeBetween,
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
import { V2Bg, V2Dim, V2Icon, V2Locale, V2Logo, V2Pill, V2Stage, box, stageBox, useFit } from "./v2";

export type MapBoot = { id: string; sheet: "directions" | "arrival" };

interface PersonalMapProps {
  state: OffdayState;
  t: (text: LocalizedText) => string;
  /** Simulated NFC (Enter on a keyboard, as in the v2 demo). */
  onScan: () => void;
  onDraw: (animalId: string) => void;
  onVisited?: (animalId: string) => void;
  onFinish?: () => void;
  /** Open directions or the arrival sheet after a story page. */
  boot?: MapBoot | null;
  onBootConsumed?: () => void;
  /** Full-screen story before directions or the arrival check. */
  onStory?: (kind: "directions" | "arrival", animalId: string) => void;
}

type Sheet = "none" | "list" | "directions" | "arrival" | "confirm";

/** Map viewport starts right under the logo (Figma v2 "Map"). */
const MAP_TOP = 104;
/** Top of the "Gần bạn nhất" pill: the map's bottom edge can be dragged above it. */
const NEAR_TOP = 685;
const MAP_W = 864;
const MAP_H = MAP_W / MAP_ASPECT;
const MAX_ZOOM = 3.6;

export function PersonalMap(props: PersonalMapProps) {
  return (
    <V2Stage label={props.t({ en: "Your map", vi: "Bản đồ của bạn" })}>
      <MapScreen {...props} />
    </V2Stage>
  );
}

function MapScreen({ state, t, onScan, onDraw, onVisited, onFinish, boot, onBootConsumed, onStory }: PersonalMapProps) {
  const { locale } = useExplorer();
  const { fix, status: geoStatus } = useGeolocation();
  const { heading, needsGesture, denied: compassDenied, request } = useHeading();
  const [admin, setAdmin] = useState<AdminMapData>({ affine: null, pins: {} });
  const [sheet, setSheet] = useState<Sheet>("none");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [originId, setOriginId] = useState("cong-a");
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [navigating, setNavigating] = useState(false);
  const [sim, setSim] = useState<(MapPoint & { heading: number }) | null>(null);
  const [stepCursor, setStepCursor] = useState(0);
  const [tagInput, setTagInput] = useState("");
  const [tagError, setTagError] = useState("");
  const [nfcBusy, setNfcBusy] = useState(false);
  const [toast, setToast] = useState("");
  const fit = useFit();
  const edges = stageBox(fit);
  const VW = edges.w;
  const VH = Math.max(120, edges.bottom - MAP_TOP);
  const minScale = Math.max(VW / MAP_W, (NEAR_TOP - MAP_TOP - 18) / MAP_H);
  const [view, setView] = useState({ s: minScale * 1.15, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const gpsNode = useRef<string | null>(null);
  const storyRef = useRef(onStory);
  storyRef.current = onStory;
  /** Arrival: the "arrived" story beat first when there is one, then the arrival pill. */
  const reachTarget = (id: string) => {
    if (storyRef.current) storyRef.current("arrival", id);
    else setSheet("arrival");
  };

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

  /** Keep the map over the viewport; extra white room at the bottom lets it clear the pill and button. */
  const clampView = useCallback(
    (next: { s: number; x: number; y: number }) => {
      const s2 = Math.min(MAX_ZOOM, Math.max(minScale, next.s));
      const mw = MAP_W * s2;
      const mh = MAP_H * s2;
      const x = mw <= VW ? (VW - mw) / 2 : Math.min(0, Math.max(VW - mw, next.x));
      const padBottom = Math.max(0, VH - (NEAR_TOP - MAP_TOP) + 18);
      const yMax = 0;
      const yMin = VH - mh - padBottom;
      const y = yMin > yMax ? yMax : Math.min(yMax, Math.max(yMin, next.y));
      return { s: s2, x, y };
    },
    [VW, VH, minScale]
  );

  const commitView = useCallback(
    (next: { s: number; x: number; y: number }) => {
      const clamped = clampView(next);
      viewRef.current = clamped;
      setView(clamped);
    },
    [clampView]
  );

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) => {
      const prev = viewRef.current;
      const s2 = Math.min(MAX_ZOOM, Math.max(minScale, prev.s * factor));
      const k = s2 / prev.s;
      commitView({ s: s2, x: cx - (cx - prev.x) * k, y: cy - (cy - prev.y) * k });
    },
    [commitView, minScale]
  );

  /** Centre a map point (in %) in the visible part of the viewport. */
  const centerOn = useCallback(
    (pct: { x: number; y: number }, scale?: number) => {
      const s2 = scale ?? viewRef.current.s;
      const px = (pct.x / 100) * MAP_W * s2;
      const py = (pct.y / 100) * MAP_H * s2;
      commitView({ s: s2, x: VW / 2 - px, y: (NEAR_TOP - MAP_TOP) / 2 - py });
    },
    [VW, commitView]
  );

  const flash = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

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
          reachTarget(targetId);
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
      reachTarget(targetId);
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

  // Open on the visitor's spot; re-fit when the screen size changes.
  const standPos = nodePos(standId);
  useLayoutEffect(() => {
    if (standPos) centerOn(standPos, Math.max(viewRef.current.s, minScale * 1.15));
    else commitView(viewRef.current);
    // Only the viewport size re-centres; later moves are the visitor's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [VW, VH]);

  // Fit the whole route above the directions card.
  const routeKey = route && targetId ? `${targetId}:${route.path.join(",")}` : "";
  useEffect(() => {
    if (!routeKey || !route || !targetId) return;
    const pts = drawRoute(route.path, originId, targetId)?.points ?? [];
    if (pts.length < 2) return;
    const xs = pts.map((p) => (p.x / 100) * MAP_W);
    const ys = pts.map((p) => (p.y / 100) * MAP_H);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = Math.max(x1 - x0, 60);
    const h = Math.max(y1 - y0, 60);
    const avail = NEAR_TOP - MAP_TOP - 10;
    const s2 = Math.min(MAX_ZOOM * 0.6, Math.max(minScale, Math.min((VW - 90) / w, (avail - 70) / h)));
    commitView({ s: s2, x: VW / 2 - (x0 + w / 2) * s2, y: avail / 2 - (y0 + h / 2) * s2 });
    // routeKey captures the route; the rest are stable for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const toFrame = (event: { clientX: number; clientY: number }, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: (event.clientX - r.left) / fit.s, y: (event.clientY - r.top) / fit.s };
  };

  const closeRoute = () => {
    setSheet("none");
    setNavigating(false);
    setSim(null);
    setRoute(null);
  };

  const arriveRef = useRef(onArrive);
  arriveRef.current = onArrive;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter") return;
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "BUTTON")) return;
      event.preventDefault();
      if (sheet === "arrival") void arriveRef.current();
      else if (sheet === "none" && !navigating) onScan();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet, navigating, onScan]);

  const near = (() => {
    if (sheet === "arrival" && target) {
      return {
        l1: t({ en: "You're here!", vi: "Đã đến nơi!" }),
        l2: t({ en: `Tap to scan NFC · ${target.short.en}`, vi: `Chạm để quét NFC · ${target.short.vi}` }),
        go: () => void onArrive(),
      };
    }
    if (navigating && target) {
      const left = route ? Math.max(0, Math.round(route.dist * (1 - stepCursor / Math.max(1, steps.length)))) : 0;
      return {
        l1: t({ en: "On the way to", vi: "Trên đường đến" }),
        l2: steps[stepCursor] ?? t({ en: `${target.short.en} · ${left} m to go`, vi: `Chuồng ${target.short.vi} · Còn ${left}m` }),
        go: undefined,
      };
    }
    if (suggestion) {
      return {
        l1: t({ en: "Nearest to you", vi: "Gần bạn nhất" }),
        l2: t({
          en: `${suggestion.animal.short.en} · ${Math.round(suggestion.route.dist)} m`,
          vi: `Chuồng ${suggestion.animal.short.vi} - ${Math.round(suggestion.route.dist)}m`,
        }),
        go: () => requestDirections(suggestion.animal.id),
      };
    }
    return {
      l1: t({ en: "Nearest to you", vi: "Gần bạn nhất" }),
      l2:
        count >= ANIMALS.length
          ? t({ en: `You drew all ${ANIMALS.length} enclosures`, vi: `Đã vẽ hết ${ANIMALS.length} chuồng` })
          : t({ en: "Tap an enclosure for directions", vi: "Chạm ô chuồng để chỉ đường" }),
      go: undefined,
    };
  })();

  return (
    <>
      <div
        className="od-v2-abs od-v2-mapvp"
        style={box(edges.x, MAP_TOP, VW, VH)}
        data-testid="od-map"
        onPointerDown={(event) => {
          pointers.current.set(event.pointerId, toFrame(event, event.currentTarget));
          moved.current = false;
        }}
        onPointerMove={(event) => {
          const map = pointers.current;
          const prev = map.get(event.pointerId);
          if (!prev) return;
          const p = toFrame(event, event.currentTarget);
          if (map.size >= 2) {
            const other = [...map.entries()].find(([id]) => id !== event.pointerId)?.[1];
            if (other) {
              const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
              const d1 = Math.hypot(p.x - other.x, p.y - other.y);
              if (d0 > 5) zoomAt(d1 / d0, (p.x + other.x) / 2, (p.y + other.y) / 2);
            }
            moved.current = true;
          } else {
            const dx = p.x - prev.x;
            const dy = p.y - prev.y;
            if (!moved.current && Math.abs(dx) + Math.abs(dy) <= 3) return;
            if (!moved.current) event.currentTarget.setPointerCapture(event.pointerId);
            moved.current = true;
            const v = viewRef.current;
            commitView({ ...v, x: v.x + dx, y: v.y + dy });
          }
          map.set(event.pointerId, p);
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId);
        }}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
        }}
        onWheel={(event) => {
          const p = toFrame(event, event.currentTarget);
          zoomAt(Math.exp(-event.deltaY * 0.0016), p.x, p.y);
        }}
      >
        <div className="world" style={{ width: MAP_W, height: MAP_H, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="bg" src={MAP_IMAGE} alt={t({ en: "Illustrated map of Saigon Zoo", vi: "Bản đồ minh họa Thảo Cầm Viên" })} draggable={false} />
          {showRoute && drawing && (
            <svg className="od-route" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d={drawing.d} fill="none" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
              <path d={drawing.d} fill="none" stroke="#111111" strokeWidth="0.55" strokeLinecap="round" strokeLinejoin="round" />
              {drawing.stubs.map((stub) => (
                <path key={`${stub.x1}-${stub.y1}`} d={`M${stub.x1.toFixed(2)} ${stub.y1.toFixed(2)} L${stub.x2.toFixed(2)} ${stub.y2.toFixed(2)}`} fill="none" stroke="#111111" strokeWidth="0.35" strokeDasharray="0.55 0.85" strokeLinecap="round" />
              ))}
            </svg>
          )}
          {ANIMALS.map((animal) => {
            const stored = state.drawings[animal.id];
            const ink = Boolean(stored && !isBlankDrawing(stored.dataUrl));
            const pos = cellPosition(animal);
            const src = ink ? stored!.dataUrl : DOODLE_SRC[animal.id];
            return (
              <button
                key={animal.id}
                type="button"
                className={`od-v2-cell${ink ? " drawn" : " undrawn"}${animal.id === targetId && showRoute ? " is-target" : ""}`}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                data-cell={animal.id}
                aria-label={t(animal.name)}
                onClick={() => {
                  if (moved.current) return;
                  requestDirections(animal.id);
                }}
              >
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt="" className={ink ? `od-m-${pickMotion(animal.id)}` : undefined} />
                ) : (
                  <span aria-hidden>{animal.emoji}</span>
                )}
              </button>
            );
          })}
          {target && showRoute && <span className="od-dest" style={{ left: `${target.cell.x}%`, top: `${target.cell.y}%` }} aria-hidden />}
          {you && (
            <span className="od-you" style={{ left: `${you.x}%`, top: `${you.y}%`, transform: `scale(${Math.max(0.6, 1.2 / view.s)})` }} aria-hidden>
              {arrow != null && <span className="od-cone" style={{ ["--heading" as string]: `${arrow}deg` }} />}
            </span>
          )}
        </div>
      </div>

      <div className="od-v2-head" aria-hidden />
      <V2Logo />
      <V2Locale />
      <h1 className="sr-only">{t({ en: "Your map", vi: "Bản đồ của bạn" })}</h1>

      {sheet !== "directions" && (
        <>
          <button
            type="button"
            className="od-v2-fab"
            style={box(308, 513, 73, 75)}
            aria-label={t({ en: `Your library, ${count} of ${ANIMALS.length} drawn`, vi: `Thư viện, đã vẽ ${count} / ${ANIMALS.length}` })}
            onClick={() => setSheet("list")}
          >
            <V2Bg name="fab_lib.svg" />
            <V2Icon name="ic_lib.svg" size={32} style={{ position: "absolute", left: 20, top: 11 }} />
            <b className="count">{count}/{ANIMALS.length}</b>
          </button>
          <button
            type="button"
            className="od-v2-fab"
            style={box(308, 599, 73, 75)}
            aria-label={t({ en: "My location", vi: "Vị trí của tôi" })}
            onClick={() => {
              if (needsGesture) void request();
              if (you) centerOn(you);
              if (locationNote) flash(locationNote);
              else if (compassDenied) flash(t({ en: "Compass is off.", vi: "La bàn đang tắt." }));
            }}
          >
            <V2Bg name="fab_loc.svg" />
            <V2Icon name="ic_loc.svg" size={32} style={{ position: "absolute", left: 20, top: 21 }} />
          </button>
          <button type="button" className="od-v2-near" style={box(21, 685, 363, 83)} onClick={near.go} disabled={!near.go} data-testid="od-near">
            <V2Bg name="near.svg" />
            <span style={{ top: 21 }}>{near.l1}</span>
            <span style={{ top: 41 }}>{near.l2}</span>
          </button>
          <V2Pill x={20} y={780} w={361} onClick={() => setSheet("confirm")} disabled={count === 0}>
            {t({ en: "Finish the walk", vi: "Hoàn thành hành trình" })}
          </V2Pill>
        </>
      )}

      {toast ? (
        <p className="od-v2-abs od-v2-toast" role="status">
          {toast}
        </p>
      ) : null}

      {sheet === "arrival" && tagError ? (
        <>
          <p className="od-v2-abs od-v2-toast" role="alert" style={{ top: 640 }}>{tagError}</p>
          <form className="od-v2-abs od-v2-tagform" onSubmit={(event) => { event.preventDefault(); submitTag(); }}>
            <input value={tagInput} onChange={(event) => setTagInput(event.target.value)} aria-label={t({ en: "Code on the tag", vi: "Mã trên thẻ" })} placeholder={target ? defaultTag(target.id) : ""} autoCapitalize="none" autoCorrect="off" />
            <button type="submit" className="od-v2-pill sm">{t({ en: "Open", vi: "Mở" })}</button>
          </form>
        </>
      ) : null}
      {sheet === "arrival" && nfcBusy ? (
        <p className="od-v2-abs od-v2-toast" role="status">{t({ en: "Hold the tag near the phone.", vi: "Đưa thẻ lại gần máy." })}</p>
      ) : null}

      {sheet === "list" && (
        <>
          <V2Dim onClick={() => setSheet("none")} label={t({ en: "Close", vi: "Đóng" })} />
          <div className="od-v2-abs od-v2-lib" role="dialog" aria-modal="true" aria-labelledby="od-lib-title">
            <V2Bg name="lib_card.svg" />
            <span className="hc">{count}/{ANIMALS.length}</span>
            <h2 id="od-lib-title">{t({ en: "Your library", vi: "Thư viện của bạn" })}</h2>
            <button type="button" className="od-v2-x" style={box(298, 28)} aria-label={t({ en: "Close", vi: "Đóng" })} onClick={() => setSheet("none")}>
              <V2Bg name="lib_close_bg.svg" />
              <V2Icon name="ic_close.svg" size={24} />
            </button>
            <ul className="grid">
              {ANIMALS.map((animal) => {
                const stored = state.drawings[animal.id];
                const done = Boolean(stored && !isBlankDrawing(stored.dataUrl));
                const here = animal.id === standId;
                const leg = here ? null : routeBetween(standId, animal.id);
                const src = done ? stored!.dataUrl : DOODLE_SRC[animal.id];
                return (
                  <li key={animal.id}>
                    <button
                      type="button"
                      className={`item${done ? " drawn" : " undrawn"}`}
                      onClick={() => {
                        setSheet("none");
                        requestDirections(animal.id);
                      }}
                    >
                      <span className="th">
                        {src ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={src} alt="" />
                        ) : (
                          <span aria-hidden>{animal.emoji}</span>
                        )}
                      </span>
                      <b>{t(animal.short)}</b>
                      <small>{here ? t({ en: "You are here", vi: "Đang ở đây" }) : leg ? `${Math.round(leg.dist)} m` : "—"}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="credit">{t({ en: "Paths referenced from OSM · © OpenStreetMap contributors", vi: "Lối đi tham khảo OSM · © OpenStreetMap contributors" })}</p>
          </div>
        </>
      )}

      {sheet === "directions" && target && (
        <div className="od-v2-abs od-v2-sheet" role="dialog" aria-labelledby="od-dir-title">
          <V2Bg name="sheet.svg" />
          <button type="button" className="od-v2-x" style={box(308, 30)} aria-label={t({ en: "Close", vi: "Đóng" })} onClick={closeRoute}>
            <V2Bg name="sheet_close_bg.svg" />
            <V2Icon name="ic_close2.svg" size={24} />
          </button>
          <h2 id="od-dir-title">{t({ en: target.short.en, vi: `Chuồng ${target.short.vi}` })}</h2>
          <div className="info">
            <div>
              {t({ en: "Distance", vi: "Khoảng cách" })}: {route ? `${Math.round(route.dist)}m` : "—"}
            </div>
            <div>
              {t({ en: "Time", vi: "Thời gian" })}: {route ? t({ en: `${walkMinutes(route.dist)} min`, vi: `${walkMinutes(route.dist)} phút` }) : "—"}
            </div>
          </div>
          <V2Pill
            x={200}
            y={78}
            w={142}
            h={40}
            small
            disabled={!route}
            onClick={() => {
              setStepCursor(0);
              setNavigating(true);
              setSheet("none");
            }}
          >
            {t({ en: "Directions", vi: "Dẫn đường" })}
            <V2Icon name="ic_nearme.svg" size={20} />
          </V2Pill>
        </div>
      )}

      {sheet === "confirm" && (
        <>
          <V2Dim onClick={() => setSheet("none")} label={t({ en: "Back", vi: "Quay lại" })} />
          <div className="od-v2-card" style={box(46, 350)} role="dialog" aria-modal="true" aria-labelledby="od-cf-text">
            <V2Bg name="confirm_card.svg" />
            <p id="od-cf-text" style={{ top: 30 }}>{t({ en: "Do you want to\nfinish the walk?", vi: "Bạn muốn\nhoàn thành hành trình" })}</p>
            <button type="button" className="od-v2-link" style={box(40, 84, 90, 40)} onClick={() => setSheet("none")}>
              {t({ en: "Back", vi: "Quay lại" })}
            </button>
            <V2Pill x={154} y={84} w={118} h={40} small onClick={() => { setSheet("none"); onFinish?.(); }}>
              {t({ en: "Confirm", vi: "Xác nhận" })}
            </V2Pill>
          </div>
        </>
      )}
    </>
  );
}
