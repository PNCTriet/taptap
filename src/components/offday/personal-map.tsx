"use client";

import { goalText, nextMilestone } from "@/data/offday/milestones";
import { WRAP_PAUSE } from "@/data/offday/wrap-lines";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ANIMALS, EGGS, getSpot, type OffdaySpot } from "@/data/offday/animals";
import { stickerSrc } from "@/data/offday/stickers";
import { MAP_BOT_PROFILE, MAP_TOP_PROFILE } from "@/data/offday/map-profile";
import { PATH_GRAPH, type MapPoint } from "@/data/offday/path-graph";
import { trackOnMap } from "@/features/offday/wrapped/tour";
import { EMPTY_ADMIN_MAP, latLngToPercent, type AdminMapData } from "@/lib/offday/calibration";
import { haversine, type OffdayTrack } from "@/lib/offday/track";
import { isBlankDrawing } from "@/lib/offday/drawing";
import { MAP_H, MAP_IMAGE, MAP_W } from "@/lib/offday/map";
import { animalForTag, defaultTag, drawRoute, nearestNodeId, nearestUndrawn, nodePos, routeBetween, walkMinutes, type RouteResult } from "@/lib/offday/route";
import type { OffdayState } from "@/lib/offday/state";
import { pilotLog } from "@/lib/offday/pilot-track";
import { readNfcTag, webNfcSupported } from "./nfc";
import { StopPhoto, useStopPhotos } from "./stop-photo";
import { useLivePeers } from "./use-live";
import { useGeolocation, useHeading } from "./use-sensors";
import { V2Bg, V2Dim, V2Icon, V2Logo, V2Pill, V2Stage, box, stageBox, useFit, type T } from "./v2";

interface PersonalMapProps {
  state: OffdayState;
  t: T;
  onOpen: (spotId: string) => void;
  lang: "en" | "vi";
  onLang: (lang: "en" | "vi") => void;
  onVisited?: (animalId: string) => void;
  onFinish?: () => void;
  /** Calibration, enclosure GPS and NFC photos published from /admin/map. */
  admin?: AdminMapData;
  /** The visit's recorded GPS track, drawn as the walked trail. */
  track?: OffdayTrack | null;
  onProfile?: () => void;
  /** Opens on the way to this stop. */
  heading?: string;
  /** Opens the growing wrap. */
  onWrap?: () => void;
}

/** Within this distance of an enclosure's surveyed GPS point the visitor has arrived (m). */
const ARRIVE_METERS = 18;

type Sheet = "none" | "list" | "directions" | "arrival" | "confirm";
type View = { s: number; x: number; y: number };

/** Map viewport starts right under the logo (Figma v2 "Map"). */
const MAP_TOP = 104;
/** Top of the "Gần bạn nhất" pill: the map's bottom edge can be dragged above it (round 2). */
const NEAR_TOP = 685;

/** Drawn art between x0 and x1 (map px): [top, bottom], from Thư's map profile. */
function artYLimits(x0: number, x1: number): [number, number] {
  const n = MAP_TOP_PROFILE.length;
  const i0 = Math.max(0, Math.floor((x0 / MAP_W) * n));
  const i1 = Math.min(n - 1, Math.floor((x1 / MAP_W) * n));
  let top = MAP_H;
  let bottom = 0;
  for (let i = i0; i <= i1; i++) {
    top = Math.min(top, MAP_TOP_PROFILE[i] ?? 0);
    bottom = Math.max(bottom, MAP_BOT_PROFILE[i] ?? MAP_H);
  }
  return [Math.max(0, top - 6), Math.min(MAP_H, bottom + 6)];
}

/** Picture slot of a pin in map px. Enclosures use the surveyed snap box when there is one. */
function slotOf(spot: { id: string; cell: { x: number; y: number; w: number; h: number } }) {
  const b = PATH_GRAPH.animalSnap[spot.id]?.box;
  if (b) return { x: (b[0] / 100) * MAP_W, y: (b[1] / 100) * MAP_H, w: (b[2] / 100) * MAP_W, h: (b[3] / 100) * MAP_H };
  const w = (spot.cell.w / 100) * MAP_W;
  const h = (spot.cell.h / 100) * MAP_H;
  return { x: (spot.cell.x / 100) * MAP_W - w / 2, y: (spot.cell.y / 100) * MAP_H - h / 2, w, h };
}

const px = (p: MapPoint) => ({ x: (p.x / 100) * MAP_W, y: (p.y / 100) * MAP_H });

export function PersonalMap(props: PersonalMapProps) {
  return (
    <V2Stage label={props.t({ en: "Your map", vi: "Bản đồ của bạn" })} className={props.onWrap ? "is-mono" : ""}>
      <MapScreen {...props} />
    </V2Stage>
  );
}

function MapScreen({ state, t, onOpen, lang, onLang, onVisited, onFinish, admin = EMPTY_ADMIN_MAP, track = null, onProfile, heading: headTo, onWrap }: PersonalMapProps) {
  const { fix, status: geoStatus, restart: restartGeo } = useGeolocation();
  const { heading, needsGesture, denied: compassDenied, request } = useHeading();
  /** The new version shows the visitor's photos on the map; group A keeps the animal stickers. */
  const withPhotos = Boolean(onWrap);
  const stopPhotos = useStopPhotos(state.drawings, withPhotos);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [sheet, setSheet] = useState<Sheet>("none");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [originId, setOriginId] = useState("cong-a");
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [navigating, setNavigating] = useState(false);
  const [sim, setSim] = useState<(MapPoint & { heading: number; u: number }) | null>(null);
  const [tagInput, setTagInput] = useState("");
  const [tagError, setTagError] = useState("");
  const [nfcBusy, setNfcBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; ms: number } | null>(null);
  const [touch, setTouch] = useState(true);
  const fit = useFit();
  const edges = stageBox(fit);
  const VW = edges.w;
  const VH = Math.max(120, edges.bottom - MAP_TOP);
  // Cover the viewport at the widest zoom, like the demo (MINS = max(VW/WW, VH/WH)).
  const minScale = Math.max(VW / MAP_W, VH / MAP_H);
  const maxScale = Math.max(minScale * 5, 2.2);
  const [view, setView] = useState<View>({ s: minScale * 1.15, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const follow = useRef(false);
  const gpsNode = useRef<string | null>(null);

  useEffect(() => {
    setTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  const nfcById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const pin of Object.values(admin.pins)) if (pin.nfc) map[pin.id] = pin.nfc;
    return map;
  }, [admin.pins]);

  const gpsOnMap = useMemo(() => {
    if (!admin.affine || !fix) return null;
    const point = latLngToPercent(admin.affine, fix.lat, fix.lng);
    // A fix a little off the drawing (GPS error near the edge) stays on the edge instead of vanishing.
    if (point.x < -15 || point.x > 115 || point.y < -15 || point.y > 115) return null;
    return { x: Math.min(100, Math.max(0, point.x)), y: Math.min(100, Math.max(0, point.y)) };
  }, [admin.affine, fix]);

  // Realtime: share this phone's position and show the other visitors (team) on the map.
  const meName = state.user && state.user.name !== "Guest" ? state.user.name : "Khách";
  const meLive = useMemo(() => (fix ? { name: meName, lat: fix.lat, lng: fix.lng } : null), [fix, meName]);
  const { peers } = useLivePeers(meLive);
  const peersOnMap = useMemo(() => {
    if (!admin.affine) return [];
    return peers.flatMap((peer) => {
      const p = latLngToPercent(admin.affine!, peer.lat, peer.lng);
      if (p.x < -15 || p.x > 115 || p.y < -15 || p.y > 115) return [];
      return [{ ...peer, x: Math.min(100, Math.max(0, p.x)), y: Math.min(100, Math.max(0, p.y)) }];
    });
  }, [peers, admin.affine]);

  /** The walked GPS trail on the drawing (needs a calibrated map). */
  const trail = useMemo(() => trackOnMap(track, admin.affine), [track, admin.affine]);

  /**
   * Demo-v7 applyMv: keep the map over the viewport; the vertical limits follow the drawn art in the
   * visible columns, and white room at the bottom lets the map clear the pill and the finish button.
   */
  const clampView = useCallback(
    (next: View): View => {
      let s = Math.min(maxScale, Math.max(minScale, next.s));
      let mw = MAP_W * s;
      let x = mw <= VW ? (VW - mw) / 2 : Math.min(0, Math.max(VW - mw, next.x));
      let lim = artYLimits(-x / s, (VW - x) / s);
      for (let i = 0; i < 4 && (lim[1] - lim[0]) * s < VH && s < maxScale; i++) {
        const cx = (VW / 2 - x) / s;
        s = Math.min(maxScale, (VH / (lim[1] - lim[0])) * 1.01);
        mw = MAP_W * s;
        x = Math.min(0, Math.max(VW - mw, VW / 2 - cx * s));
        lim = artYLimits(-x / s, (VW - x) / s);
      }
      const padBottom = Math.max(0, VH - (NEAR_TOP - MAP_TOP) + 18);
      const yMax = -lim[0] * s;
      const yMin = VH - lim[1] * s - padBottom;
      const y = yMin > yMax ? yMax : Math.min(yMax, Math.max(yMin, next.y));
      return { s, x, y };
    },
    [VW, VH, minScale, maxScale]
  );

  const commitView = useCallback(
    (next: View) => {
      const clamped = clampView(next);
      viewRef.current = clamped;
      setView(clamped);
    },
    [clampView]
  );

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) => {
      const prev = viewRef.current;
      const s = Math.min(maxScale, Math.max(minScale, prev.s * factor));
      const k = s / prev.s;
      commitView({ s, x: cx - (cx - prev.x) * k, y: cy - (cy - prev.y) * k });
    },
    [commitView, minScale, maxScale]
  );

  /** Put a map point (in %) at the middle of the width and at `sy` down the viewport. */
  const centerOn = useCallback(
    (pct: MapPoint, scale: number, sy: number) => {
      const p = px(pct);
      commitView({ s: scale, x: VW / 2 - p.x * scale, y: sy - p.y * scale });
    },
    [VW, commitView]
  );

  const flash = useCallback((text: string, ms = 2600) => setToast({ text, ms }), []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.ms);
    return () => window.clearTimeout(id);
  }, [toast]);

  const count = ANIMALS.filter((animal) => state.drawings[animal.id]).length;
  const standId = state.order.at(-1) ?? "cong-a";
  const suggestion = useMemo(() => {
    const from = gpsOnMap ? nearestNodeId(gpsOnMap) ?? standId : standId;
    return nearestUndrawn(from, state.drawings);
  }, [gpsOnMap, standId, state.drawings]);

  const target: OffdaySpot | undefined = targetId ? getSpot(targetId) : undefined;
  const drawing = route && target ? drawRoute(route.path, originId, target.id) : null;
  const routePts = useMemo(() => (drawing ? drawing.points : []), [drawing]);

  function openDirections(id: string) {
    const spot = getSpot(id);
    if (!spot) return;
    const origin = state.order.filter((item) => item !== id).at(-1) ?? "cong-a";
    const from = gpsOnMap ? nearestNodeId(gpsOnMap) ?? origin : origin;
    setOriginId(origin);
    setTargetId(id);
    setRoute(routeBetween(from, id));
    setNavigating(false);
    setSim(null);
    setTagError("");
    setSheet("directions");
  }

  useEffect(() => {
    if (headTo) openDirections(headTo);
    // Only when the map opens for that stop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headTo]);

  function goPhoto(id: string) {
    onVisited?.(id);
    onOpen(id);
  }

  const arrive = useCallback(
    (id: string) => {
      setNavigating(false);
      setSim(null);
      setTargetId(id);
      setSheet("arrival");
      flash(touch ? "Chạm vào ô bên dưới để quét NFC" : "Nhấn Enter (hoặc chạm vào ô bên dưới) để quét NFC", 4200);
    },
    [flash, touch]
  );

  useEffect(() => {
    if (sheet !== "directions" || !targetId || !gpsOnMap || navigating) return;
    const node = nearestNodeId(gpsOnMap);
    if (!node || node === gpsNode.current) return;
    gpsNode.current = node;
    setRoute(routeBetween(node, targetId));
  }, [gpsOnMap, sheet, targetId, navigating]);

  // Without GPS the blue dot walks the route (demo: 5–11 s), and the camera follows it.
  useEffect(() => {
    if (!navigating || gpsOnMap || !targetId) return;
    const pts = routePts.length > 1 ? routePts : [nodePos(standId) ?? { x: 50, y: 93 }, nodePos(targetId) ?? { x: 50, y: 50 }];
    const pix = pts.map(px);
    const cum = [0];
    for (let i = 1; i < pix.length; i++) cum.push(cum[i - 1]! + Math.hypot(pix[i]!.x - pix[i - 1]!.x, pix[i]!.y - pix[i - 1]!.y));
    const total = cum[cum.length - 1] || 1;
    const duration = Math.min(11000, Math.max(5000, total * 22 * (MAP_W / 1715)));
    const started = performance.now();
    follow.current = true;
    let frame = 0;
    const tick = (now: number) => {
      const u = Math.min(1, (now - started) / duration);
      const d = u * total;
      let i = 1;
      while (i < cum.length - 1 && cum[i]! < d) i++;
      const f = (d - cum[i - 1]!) / Math.max(1e-6, cum[i]! - cum[i - 1]!);
      const a = pts[i - 1]!;
      const b = pts[i]!;
      const pos = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      const pa = px(a);
      const pb = px(b);
      setSim({ ...pos, u, heading: (Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180) / Math.PI + 90 });
      if (follow.current) {
        const v = viewRef.current;
        const p = px(pos);
        commitView({ s: v.s, x: v.x + (VW / 2 - p.x * v.s - v.x) * 0.12, y: v.y + (VH * 0.45 - p.y * v.s - v.y) * 0.12 });
      }
      if (u >= 1) {
        arrive(targetId);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // routePts belongs to this route; the walk restarts only when navigation starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigating, gpsOnMap, targetId]);

  useEffect(() => {
    if (!navigating || !targetId) return;
    const spot = getSpot(targetId);
    if (!spot) return;
    const pin = admin.pins[targetId];
    if (fix && pin?.lat !== undefined && pin.lng !== undefined) {
      if (haversine(fix, { lat: pin.lat, lng: pin.lng }) <= ARRIVE_METERS) arrive(targetId);
      return;
    }
    if (!gpsOnMap) return;
    const cell = { x: spot.cell.x, y: spot.cell.y };
    if (Math.hypot(gpsOnMap.x - cell.x, gpsOnMap.y - cell.y) < 2.5) arrive(targetId);
  }, [navigating, gpsOnMap, fix, admin.pins, targetId, arrive]);

  const you = sim ?? gpsOnMap ?? (sheet === "arrival" && target ? nodePos(target.id) : nodePos(standId));
  const arrow = heading ?? sim?.heading ?? null;
  const showRoute = routePts.length > 1 && (sheet === "directions" || navigating);

  const locationNote =
    geoStatus === "denied"
      ? "Trình duyệt đang chặn vị trí. Bật lại: Cài đặt > Quyền riêng tư > Dịch vụ định vị (iPhone) hoặc biểu tượng ổ khoá cạnh địa chỉ web (Android), rồi chạm lại."
      : geoStatus === "unavailable"
        ? "Máy chưa lấy được vị trí. Bật GPS và thử lại ở ngoài trời."
        : geoStatus === "pending"
          ? "Đang tìm vị trí của bạn…"
          : !admin.affine
            ? "Đã có vị trí, nhưng ban tổ chức chưa căn toạ độ bản đồ, nên chấm xanh tạm đi theo lối. Bản đồ sẽ tự cập nhật khi được căn."
            : !gpsOnMap
              ? "Bạn đang ở ngoài khu vực bản đồ Thảo Cầm Viên."
              : "";

  // Locate button turns on follow: the camera keeps the real GPS dot in view as you walk.
  useEffect(() => {
    if (!follow.current || !gpsOnMap || navigating) return;
    const v = viewRef.current;
    const p = px(gpsOnMap);
    commitView({ s: v.s, x: VW / 2 - p.x * v.s, y: VH * 0.45 - p.y * v.s });
    // Only a new GPS point moves the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsOnMap]);

  async function scanAt(id: string) {
    if (!webNfcSupported()) {
      goPhoto(id);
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
        setTagError("Mã này không thuộc chuồng nào.");
        return;
      }
      goPhoto(found.id);
    } catch {
      setTagError("Không đọc được thẻ. Nhập mã giúp.");
    } finally {
      window.clearTimeout(timer);
      setNfcBusy(false);
    }
  }

  /** Demo "Enter = quét NFC": the enclosure you are heading to, or the nearest one not drawn yet. */
  function nfcScan() {
    const id = targetId ?? suggestion?.animal.id ?? null;
    if (!id) {
      flash("Bạn đã vẽ hết các chuồng có sẵn rồi");
      return;
    }
    void scanAt(id);
  }

  function submitTag() {
    const found = animalForTag(tagInput, nfcById);
    if (!found) {
      setTagError("Mã này không thuộc chuồng nào.");
      return;
    }
    goPhoto(found.id);
  }

  // Open on the visitor's spot (demo: S0 = MINS × 1.15, at 45% of the height); re-fit on resize.
  useLayoutEffect(() => {
    const at = nodePos(standId);
    if (at) centerOn(at, Math.max(viewRef.current.s, minScale * 1.15), VH * 0.45);
    else commitView(viewRef.current);
    // Only the viewport size re-centres; later moves are the visitor's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [VW, VH]);

  // Map 2: fit the route and the visitor between the logo and the directions card (demo fitPts 90 / 210).
  const routeKey = route && targetId && sheet === "directions" ? `${targetId}:${route.path.join(",")}` : "";
  useEffect(() => {
    if (!routeKey) return;
    const all = [...routePts, ...(nodePos(standId) ? [nodePos(standId)!] : [])].map(px);
    if (!all.length) return;
    const x0 = Math.min(...all.map((p) => p.x));
    const x1 = Math.max(...all.map((p) => p.x));
    const y0 = Math.min(...all.map((p) => p.y));
    const y1 = Math.max(...all.map((p) => p.y));
    const w = Math.max(x1 - x0, 60);
    const h = Math.max(y1 - y0, 60);
    const top = 90 - MAP_TOP + 20;
    const avail = VH - top - 210;
    const s = Math.min(maxScale * 0.6, Math.max(minScale, Math.min((VW - 90) / w, (avail - 70) / h)));
    commitView({ s, x: VW / 2 - (x0 + w / 2) * s, y: top + avail / 2 - (y0 + h / 2) * s });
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
    setTargetId(null);
  };

  const keyRef = useRef<() => void>(() => undefined);
  keyRef.current = () => {
    if (sheet === "arrival" && target) void scanAt(target.id);
    else if (navigating && target) arrive(target.id);
    else if (sheet === "none" || sheet === "directions") nfcScan();
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter") return;
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "BUTTON")) return;
      event.preventDefault();
      keyRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const near = (() => {
    if (sheet === "arrival" && target) {
      return {
        l1: t({ en: "You're here", vi: "Đã đến nơi!" }),
        l2: `${touch ? t({ en: "Tap to scan", vi: "Chạm để quét NFC" }) : t({ en: "Press Enter to scan", vi: "Nhấn Enter để quét NFC" })} · ${t(target.short)}`,
        go: () => void scanAt(target.id),
      };
    }
    if (navigating && target) {
      const left = route ? Math.max(0, Math.round(route.dist * (1 - (sim?.u ?? 0)))) : 0;
      return { l1: t({ en: "On the way", vi: "Trên đường đến" }), l2: `${t(target.short)} · ${left}m`, go: () => arrive(target.id) };
    }
    if (suggestion) {
      return {
        l1: t({ en: "Nearest", vi: "Gần bạn nhất" }),
        l2: `${t(suggestion.animal.short)} · ${Math.round(suggestion.route.dist)}m`,
        go: () => openDirections(suggestion.animal.id),
      };
    }
    return { l1: t({ en: "Nearest", vi: "Gần bạn nhất" }), l2: t({ en: `All ${ANIMALS.length} enclosures have a photo`, vi: `Đã có ảnh đủ ${ANIMALS.length} chuồng` }), go: undefined };
  })();

  /** Field photo of the NFC spot for the enclosure the visitor is heading to or standing at. */
  const nfcPhoto = (() => {
    if (!target || !(sheet === "directions" || sheet === "arrival" || navigating)) return null;
    const pin = admin.pins[target.id];
    return pin?.photo ? { url: pin.photo, note: pin.note ?? "", name: t(target.short) } : null;
  })();

  const inv = 1 / view.s;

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
            follow.current = false;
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
          <img className="bg" src={MAP_IMAGE} alt="Bản đồ Thảo Cầm Viên" draggable={false} />
          {trail && (
            <svg className="od-trail" viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden data-testid="od-trail">
              <path
                d={trail.map((p, i) => `${i ? "L" : "M"}${px(p).x.toFixed(1)} ${px(p).y.toFixed(1)}`).join("")}
                fill="none"
                stroke="#2d7ff9"
                strokeOpacity={0.55}
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          {showRoute && (
            <svg className="od-route" viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden>
              {(
                [
                  ["#ffffff", 13],
                  ["#111111", 6],
                ] as const
              ).map(([color, width]) => (
                <path
                  key={color}
                  d={routePts.map((p, i) => `${i ? "L" : "M"}${px(p).x.toFixed(1)} ${px(p).y.toFixed(1)}`).join("")}
                  fill="none"
                  stroke={color}
                  strokeWidth={width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </svg>
          )}
          {ANIMALS.map((animal, i) => {
            const stored = state.drawings[animal.id];
            const ink = Boolean(stored && (stored.photoDataUrl || !isBlankDrawing(stored.dataUrl)));
            const slot = slotOf(animal);
            const isTarget = animal.id === targetId && (sheet === "directions" || navigating || sheet === "arrival");
            const dim = Boolean(targetId) && !isTarget && (sheet === "directions" || navigating);
            return (
              <button
                key={animal.id}
                type="button"
                className={`od-v2-mk${ink ? " drawn" : " undrawn"}${dim ? " dim" : ""}${isTarget ? " target" : ""}`}
                style={{ left: slot.x, top: slot.y, width: slot.w, height: slot.h }}
                data-cell={animal.id}
                data-kind="enclosure"
                aria-label={t(animal.name)}
                onClick={() => {
                  if (moved.current || navigating) return;
                  openDirections(animal.id);
                }}
              >
                <span className={`pin${ink ? " has-photo" : ""}`}>
                  {withPhotos ? (
                    <StopPhoto src={stopPhotos[animal.id]} tilt={[-5, 4, -3, 6][i % 4]} />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={stickerSrc(animal.id)} alt="" />
                  )}
                </span>
                <span className="lbl">{t(animal.short)}</span>
              </button>
            );
          })}
          {EGGS.map((egg) => {
            const slot = slotOf(egg);
            const isTarget = egg.id === targetId && (sheet === "directions" || navigating || sheet === "arrival");
            return (
              <button
                key={egg.id}
                type="button"
                className={`od-v2-egg${isTarget ? " target" : ""}`}
                style={{ left: slot.x, top: slot.y, width: slot.w, height: slot.h }}
                data-egg={egg.id}
                data-kind="egg"
                aria-label={t(egg.name)}
                onClick={() => {
                  if (moved.current || navigating) return;
                  openDirections(egg.id);
                }}
              >
                <span className="pin">
                  {withPhotos ? (
                    <StopPhoto src={stopPhotos[egg.id]} tilt={4} hidden />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={stickerSrc(egg.id)} alt="" />
                  )}
                </span>
                <span className="lbl">{t(egg.short)}</span>
              </button>
            );
          })}
          {(admin.places ?? []).map((place) => (
            <span
              key={place.id}
              className="od-v2-place"
              style={{ left: px(place).x, top: px(place).y, transform: `scale(${inv})` }}
              data-testid="od-place"
              title={place.name}
            >
              <i />
              <em>{place.name}</em>
            </span>
          ))}
          {peersOnMap.map((peer) => (
            <span
              key={peer.id}
              className="od-v2-peer"
              style={{ left: px(peer).x, top: px(peer).y, transform: `scale(${inv})` }}
              data-testid="od-peer"
              title={peer.name}
            >
              <i>{peer.name.trim().charAt(0).toUpperCase() || "?"}</i>
              <em>{peer.name}</em>
            </span>
          ))}
          {you && (
            <span className="od-v2-you" style={{ left: px(you).x, top: px(you).y, transform: `scale(${inv})` }} aria-hidden>
              <i />
              {arrow != null && <b style={{ transform: `rotate(${arrow}deg)` }} />}
            </span>
          )}
        </div>
      </div>

      <div className="od-v2-head" aria-hidden />
      <V2Logo />
      <h1 className="sr-only">{t({ en: "Your map", vi: "Bản đồ của bạn" })}</h1>
      {onProfile ? (
        <>
          <button type="button" className="od-v2-abs od-lang" data-testid="od-lang" onClick={() => onLang(lang === "en" ? "vi" : "en")}>
            {lang === "en" ? "VI" : "EN"}
          </button>
          <button type="button" className="od-v2-abs od-v2-me" onClick={onProfile} aria-label={t({ en: "Profile", vi: "Hồ sơ" })} data-testid="od-profile">
            {(state.user?.name && state.user.name !== "Guest" ? state.user.name : "?").trim().charAt(0).toUpperCase()}
          </button>
        </>
      ) : null}
      {nfcPhoto && !photoOpen ? (
        <button type="button" className="od-v2-abs od-v2-nfcph" onClick={() => { pilotLog("nfc_photo_open", { stationId: target?.id, step: "map" }); setPhotoOpen(true); }} aria-label="Xem ảnh chỗ đặt thẻ NFC" data-testid="od-nfc-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={nfcPhoto.url} alt="" />
          <span>Thẻ NFC ở đây</span>
        </button>
      ) : null}

      {sheet !== "directions" && (
        <>
          {onWrap ? (
            <button type="button" className="od-v2-abs od-v2-wrap" onClick={onWrap} data-testid="od-wrap-progress">
              <i aria-hidden />
              {goalText(count, lang)}
            </button>
          ) : null}
          <button type="button" className="od-v2-fab" style={box(308, 513, 73, 75)} aria-label={t({ en: `Collection, ${count}/${ANIMALS.length}`, vi: `Bộ sưu tập, ${count}/${ANIMALS.length}` })} onClick={() => setSheet("list")}>
            <V2Bg name="fab_lib.svg" />
            <V2Icon name="ic_lib.svg" size={32} style={{ position: "absolute", left: 20, top: 11 }} />
            <b className="count">
              {count}/{ANIMALS.length}
            </b>
          </button>
          <button
            type="button"
            className="od-v2-fab"
            style={box(308, 599, 73, 75)}
            aria-label={t({ en: "My location", vi: "Vị trí của tôi" })}
            onClick={() => {
              if (needsGesture) void request();
              if (geoStatus !== "live") restartGeo();
              follow.current = Boolean(gpsOnMap);
              if (you) centerOn(you, Math.max(viewRef.current.s, 1.3), VH * 0.45);
              if (locationNote) flash(locationNote, 4200);
              else if (compassDenied) flash("La bàn đang tắt.");
              else if (fix) flash(`Đang theo vị trí của bạn (±${Math.round(fix.acc)} m)`);
            }}
          >
            <V2Bg name="fab_loc.svg" />
            <V2Icon name="ic_loc.svg" size={32} style={{ position: "absolute", left: 20, top: 21 }} />
          </button>
          <button type="button" className="od-v2-near od-ink-near" style={box(21, 685, 363, 83)} onClick={near.go} disabled={!near.go} data-testid="od-near">
            <span style={{ top: 21 }}>{near.l1}</span>
            <span style={{ top: 41 }}>{near.l2}</span>
          </button>
          <V2Pill
            x={20}
            y={780}
            w={361}
            yellow
            onClick={() => {
              if (count === 0) flash(t({ en: "Take at least one photo first", vi: "Hãy chụp ít nhất một chuồng trước" }));
              else setSheet("confirm");
            }}
          >
            {t({ en: "Finish the walk", vi: "Hoàn thành hành trình" })}
          </V2Pill>
        </>
      )}

      {toast ? (
        <p className="od-v2-abs od-v2-toast" role="status">
          {toast.text}
        </p>
      ) : null}

      {sheet === "arrival" && tagError ? (
        <>
          <p className="od-v2-abs od-v2-toast" role="alert">
            {tagError}
          </p>
          <form
            className="od-v2-abs od-v2-tagform"
            onSubmit={(event) => {
              event.preventDefault();
              submitTag();
            }}
          >
            <input value={tagInput} onChange={(event) => setTagInput(event.target.value)} aria-label="Mã trên thẻ" placeholder={target ? defaultTag(target.id) : ""} autoCapitalize="none" autoCorrect="off" />
            <button type="submit" className="od-v2-pill sm">
              Mở
            </button>
          </form>
        </>
      ) : null}
      {sheet === "arrival" && nfcBusy ? (
        <p className="od-v2-abs od-v2-toast" role="status">
          Đưa thẻ lại gần máy.
        </p>
      ) : null}

      {sheet === "list" && (
        <>
          <V2Dim onClick={() => setSheet("none")} label={t({ en: "Close", vi: "Đóng" })} />
          <div className="od-ink-lib" role="dialog" aria-modal="true" aria-labelledby="od-lib-title">
            <span className="hc">
              {count}/{ANIMALS.length}
            </span>
            <h2 id="od-lib-title">{t({ en: "Collection", vi: "Bộ sưu tập" })}</h2>
            <ul className="grid">
              {ANIMALS.map((animal) => {
                const stored = state.drawings[animal.id];
                const done = Boolean(stored && (stored.photoDataUrl || !isBlankDrawing(stored.dataUrl)));
                return (
                  <li key={animal.id}>
                    <button
                      type="button"
                      className={`item${done ? " drawn" : " undrawn"}`}
                      onClick={() => {
                        setSheet("none");
                        openDirections(animal.id);
                      }}
                    >
                      {withPhotos ? (
                        <StopPhoto src={stopPhotos[animal.id]} />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className={`od-ink-sticker${done ? "" : " is-locked"}`} src={stickerSrc(animal.id)} alt="" width={72} height={72} />
                      )}
                      <b>{t(animal.short)}</b>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="od-ink-close">
              <button type="button" className="od-ink-pill" onClick={() => setSheet("none")}>
                {t({ en: "Close", vi: "Đóng" })}
              </button>
            </div>
          </div>
        </>
      )}

      {sheet === "directions" && target && (
        <div className="od-ink-sheet" role="dialog" aria-labelledby="od-dir-title">
          <button type="button" className="od-cam-close" aria-label={t({ en: "Close", vi: "Đóng" })} onClick={closeRoute}>
            ×
          </button>
          <h2 id="od-dir-title">{t(target.name)}</h2>
          <div className="info">
            <div>
              {t({ en: "Distance", vi: "Khoảng cách" })}: {route ? `${Math.round(route.dist)}m` : "—"}
            </div>
            <div>
              {t({ en: "Walk", vi: "Thời gian" })}: {route ? `${walkMinutes(route.dist)} ${t({ en: "min", vi: "phút" })}` : "—"}
            </div>
          </div>
          <button
            type="button"
            className="od-ink-pill is-yellow"
            onClick={() => {
              follow.current = true;
              setNavigating(true);
              setSheet("none");
              commitView({ ...viewRef.current, s: Math.max(viewRef.current.s, 1.5) });
            }}
          >
            {t({ en: "Directions", vi: "Dẫn đường" })}
          </button>
        </div>
      )}

      {photoOpen && nfcPhoto && (
        <>
          <V2Dim onClick={() => setPhotoOpen(false)} label="Đóng" />
          <div className="od-v2-abs od-v2-photo" role="dialog" aria-modal="true" aria-labelledby="od-photo-title">
            <button type="button" className="od-v2-x" style={box(316, 10)} aria-label="Đóng" onClick={() => setPhotoOpen(false)}>
              <V2Bg name="lib_close_bg.svg" />
              <V2Icon name="ic_close.svg" size={24} />
            </button>
            <h2 id="od-photo-title">Thẻ NFC ở chuồng {nfcPhoto.name}</h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={nfcPhoto.url} alt={`Chỗ đặt thẻ NFC ở chuồng ${nfcPhoto.name}`} />
            {nfcPhoto.note ? <p>{nfcPhoto.note}</p> : null}
          </div>
        </>
      )}

      {sheet === "confirm" && (
        <>
          <V2Dim onClick={() => setSheet("none")} label="Quay lại" />
          <div className="od-v2-card" style={box(46, 350)} role="dialog" aria-modal="true" aria-labelledby="od-cf-text">
            <V2Bg name="confirm_card.svg" />
            <p id="od-cf-text" style={{ top: 30 }}>
              {onWrap && nextMilestone(count) ? WRAP_PAUSE[lang].ve2 : t({ en: "Finish the walk?", vi: "Bạn muốn\nhoàn thành hành trình" })}
            </p>
            <button type="button" className="od-v2-link" style={box(40, 84, 90, 40)} onClick={() => setSheet("none")}>
              {t({ en: "Back", vi: "Quay lại" })}
            </button>
            <V2Pill
              x={154}
              y={84}
              w={118}
              h={40}
              small
              onClick={() => {
                setSheet("none");
                onFinish?.();
              }}
            >
              {t({ en: "Confirm", vi: "Xác nhận" })}
            </V2Pill>
          </div>
        </>
      )}
    </>
  );
}
