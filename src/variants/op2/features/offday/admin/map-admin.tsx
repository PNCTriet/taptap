"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ANIMALS, FIRST_ANIMAL, getAnimal } from "@/variants/op2/data/offday/animals";
import { useTx } from "@/components/console/kit";
import { latLngToMapPercent, MIN_MAP_POINTS, projectLatLng, type ControlFit, type MapProjection } from "@/variants/op2/features/offday/admin/affine";
import { averageGeoReadings, collectGeoReadings, type AveragedFix, type GeoErrorCode } from "@/variants/op2/features/offday/admin/gps";
import { IllustratedMap, type IllustratedPin } from "@/variants/op2/features/offday/admin/map-stage";
import {
  ADMIN_MAP_STORAGE_KEY,
  applyCalibration,
  calibrationFixCount,
  MAX_ANCHORS,
  mergeAdminMaps,
  samePoints,
  projectionFor,
  offdayAdminMapSchema,
  parseAdminMapJson,
  serializeAdminMap,
  type AdminEnclosure,
  type CalibrationAnchor,
  type OffdayAdminMapDocument,
} from "@/variants/op2/features/offday/admin/schema";
import { loadAdminMap, saveAdminMap } from "@/variants/op2/features/offday/admin/storage";
import { fetchSharedMapDocument } from "@/variants/op2/lib/offday/calibration";
import { haversine, type TrackPoint } from "@/variants/op2/lib/offday/track";
import { toCsv, toGpx, uploadTrack, type OffdayTrackLog } from "@/variants/op2/lib/offday/tracklog";
import { useLivePeers } from "@/variants/op2/components/offday/use-live";
import { createClientSupabaseClient } from "@/lib/supabase/client";
import { isSupabasePublicEnvConfigured } from "@/lib/env";

type Mode = "calibrate" | "enclosures";

const inputClass =
  "min-h-11 w-full rounded-2xl border-[1.5px] border-[#111] bg-white px-3 text-[17px] text-[#111] outline-none focus:bg-[#fffbe8]";

function round6(value: number) {
  return String(Math.round(value * 1e6) / 1e6);
}

function coordText(value: number | null) {
  return value === null ? "" : round6(value);
}

/** The admin's own raw field log (every fix while "Field mode" is on), also saved to the server. */
const ADMIN_LOG_KEY = "taptap_offday_admin_log_v1";
type AdminLog = { startedAt: number; points: TrackPoint[] };
const LOG_COLORS = ["#1c7ed6", "#2b8a3e", "#c2255c", "#7048e8", "#e67700", "#0b7285", "#5c940d", "#862e9c"];

function loadAdminLog(): AdminLog {
  try {
    const raw = window.localStorage.getItem(ADMIN_LOG_KEY);
    const log = raw ? (JSON.parse(raw) as AdminLog) : null;
    // One log per field day: start a new one after 12 hours.
    if (log && Array.isArray(log.points) && Date.now() - log.startedAt < 12 * 3600_000) return log;
  } catch {
    /* unreadable: start over */
  }
  return { startedAt: Date.now(), points: [] };
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** What this browser had before the last sync (one copy), kept just in case. */
const BACKUP_KEY = "taptap_offday_admin_map_backup_v1";

export function OffdayMapAdmin() {
  const tx = useTx();
  const [doc, setDoc] = useState<OffdayAdminMapDocument | null>(null);
  const [mode, setMode] = useState<Mode>("calibrate");
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [animalId, setAnimalId] = useState<string>(FIRST_ANIMAL);
  const [placingAnchor, setPlacingAnchor] = useState(true);
  const [samples, setSamples] = useState(3);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsStep, setGpsStep] = useState<string | null>(null);
  const [lastFix, setLastFix] = useState<AveragedFix | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [latDraft, setLatDraft] = useState("");
  const [lngDraft, setLngDraft] = useState("");
  const [nfcDraft, setNfcDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [sync, setSync] = useState<SyncState>({ kind: "idle" });
  const [photoBusy, setPhotoBusy] = useState(false);
  const [followGps, setFollowGps] = useState(false);
  const [liveFix, setLiveFix] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [logs, setLogs] = useState<OffdayTrackLog[] | null>(null);
  const [logsBusy, setLogsBusy] = useState(false);
  const [hiddenLogs, setHiddenLogs] = useState<Set<string>>(new Set());
  const [myLog, setMyLog] = useState<AdminLog | null>(null);
  const myLogRef = useRef<AdminLog | null>(null);
  const gpsRequest = useRef(0);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const photoRef = useRef<HTMLInputElement | null>(null);
  const pushTimer = useRef<number | null>(null);
  const pendingDoc = useRef<OffdayAdminMapDocument | null>(null);

  useEffect(() => {
    const loaded = loadAdminMap(window.localStorage);
    // Keep a copy of what this browser had before syncing, in case anything goes wrong.
    try {
      const raw = window.localStorage.getItem(ADMIN_MAP_STORAGE_KEY);
      if (raw && calibrationFixCount(loaded.document) > 0) window.localStorage.setItem(BACKUP_KEY, raw);
    } catch {
      /* storage full or blocked: nothing to back up */
    }
    setDoc(loaded.document);
    setNotice(loaded.warning);
    // Merge this browser's copy with the shared one point by point: nothing typed on this phone
    // (or on another admin phone) is dropped because the other copy is "newer".
    void fetchSharedMapDocument().then((shared) => {
      if (!shared) {
        setSync({ kind: "local" });
        if (!loaded.warning && calibrationFixCount(loaded.document) > 0) {
          pendingDoc.current = loaded.document;
          schedulePush(0);
        }
        return;
      }
      setSync({ kind: "saved", at: shared.updatedAt });
      setDoc((current) => {
        const mine = current && !loaded.warning ? current : null;
        const merged = mine ? mergeAdminMaps(shared, mine) : shared;
        saveAdminMap(window.localStorage, merged);
        if (!samePoints(merged, shared)) {
          pendingDoc.current = merged;
          schedulePush(0);
        }
        return merged;
      });
    });
    return () => {
      if (pushTimer.current) window.clearTimeout(pushTimer.current);
    };
    // Runs once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Field mode: keep a live GPS dot on the map while walking between enclosures.
  useEffect(() => {
    if (!followGps || !navigator.geolocation) return;
    if (!myLogRef.current) myLogRef.current = loadAdminLog();
    let uploadedCount = -1;
    const flush = (keepalive = false) => {
      const log = myLogRef.current;
      if (!log || log.points.length < 2 || log.points.length === uploadedCount) return;
      uploadedCount = log.points.length;
      void uploadTrack({ startedAt: log.startedAt, finishedAt: null, points: log.points, source: "admin" }, keepalive).then((ok) => {
        if (!ok) uploadedCount = -1;
      });
    };
    const timer = window.setInterval(() => flush(), 30_000);
    const id = navigator.geolocation.watchPosition(
      (position) => {
        const fix = { lat: position.coords.latitude, lng: position.coords.longitude, acc: position.coords.accuracy };
        setLiveFix(fix);
        // Raw log: every fix that is not wildly off (no smoothing), so nothing walked is lost.
        const log = myLogRef.current;
        if (log && fix.acc <= 100) {
          const t = position.timestamp || Date.now();
          const last = log.points[log.points.length - 1];
          if (!last || t - last.t >= 1000) {
            const next = { ...log, points: [...log.points, { ...fix, t }].slice(-20_000) };
            myLogRef.current = next;
            setMyLog(next);
            try {
              window.localStorage.setItem(ADMIN_LOG_KEY, JSON.stringify(next));
            } catch {
              /* storage full: the server copy still has it */
            }
          }
        }
      },
      (error) => {
        if (error.code === 3) return; // still waiting for a fix; the watch keeps running
        setNotice(gpsErrorText(tx, error.code === 1 ? "denied" : "unavailable"));
        setFollowGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
    );
    return () => {
      navigator.geolocation.clearWatch(id);
      window.clearInterval(timer);
      flush(true);
    };
  }, [followGps, tx]);

  useEffect(() => {
    const log = loadAdminLog();
    myLogRef.current = log;
    setMyLog(log);
  }, []);

  async function loadLogs() {
    setLogsBusy(true);
    try {
      const res = await fetch("/api/offday/track", { cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { logs?: OffdayTrackLog[]; error?: string };
      if (!res.ok) {
        setNotice(
          res.status === 403
            ? tx("Only the admin account can see tracklogs.", "Chỉ tài khoản admin mới xem được tracklog.")
            : tx(`Could not load tracklogs (${body.error ?? res.status}).`, `Không tải được tracklog (${body.error ?? res.status}).`)
        );
        return;
      }
      setLogs(body.logs ?? []);
    } finally {
      setLogsBusy(false);
    }
  }

  function waypoints() {
    if (!doc) return [];
    return [
      ...doc.calibration.anchors.flatMap((item, index) =>
        item.lat !== null && item.lng !== null ? [{ name: `Mốc ${index + 1}`, lat: item.lat, lng: item.lng }] : []
      ),
      ...doc.enclosures.flatMap((item) => {
        const listed = getAnimal(item.animalId);
        return item.lat !== null && item.lng !== null
          ? [{ name: listed ? `Chuồng ${listed.name.vi}` : item.animalId, lat: item.lat, lng: item.lng }]
          : [];
      }),
    ];
  }

  // Everyone on the visitor map right now (team testing): watch only, the admin page does not share.
  // In field mode the admin phone also shares its position, so admins in the field see each other.
  const [myName, setMyName] = useState("Admin");
  useEffect(() => {
    if (!isSupabasePublicEnvConfigured()) return;
    void createClientSupabaseClient()
      .auth.getUser()
      .then(({ data }) => {
        const meta = (data.user?.user_metadata ?? {}) as { full_name?: string; name?: string };
        const name = meta.full_name || meta.name || data.user?.email?.split("@")[0];
        if (name) setMyName(`${name} (admin)`);
      })
      .catch(() => undefined);
  }, []);
  const meLive = useMemo(
    () => (followGps && liveFix ? { name: myName, lat: liveFix.lat, lng: liveFix.lng, acc: liveFix.acc } : null),
    [followGps, liveFix, myName]
  );
  const { peers, connected: liveConnected } = useLivePeers(meLive);

  /** Publish to the shared store a moment after the last edit, so visitors' phones get it. */
  function schedulePush(delay = 900) {
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => void pushNow(), delay);
  }

  async function pushNow() {
    const next = pendingDoc.current;
    if (!next) return;
    pendingDoc.current = null;
    setSync({ kind: "saving" });
    try {
      // Fold in what other admin phones saved meanwhile, so this push does not erase their points.
      const shared = await fetchSharedMapDocument();
      const body = shared ? mergeAdminMaps(shared, next) : next;
      const res = await fetch("/api/offday/map", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok && shared && !samePoints(body, next)) {
        setDoc((current) => {
          const merged = current ? mergeAdminMaps(body, current) : body;
          saveAdminMap(window.localStorage, merged);
          return merged;
        });
      }
      if (res.status === 503) {
        setSync({ kind: "local" });
        return;
      }
      if (res.status === 403 || res.status === 401) {
        pendingDoc.current = pendingDoc.current ?? next;
        setSync({ kind: "error", message: tx("this account is not the admin", "tài khoản này không phải admin") });
        return;
      }
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
        setSync({ kind: "error", message: problem.detail || problem.error || String(res.status) });
        pendingDoc.current = pendingDoc.current ?? next;
        return;
      }
      setSync({ kind: "saved", at: body.updatedAt });
    } catch {
      pendingDoc.current = pendingDoc.current ?? next;
      setSync({ kind: "error", message: tx("No connection. Will retry on the next edit.", "Mất mạng. Sẽ thử lại ở lần sửa tới.") });
    }
  }

  const anchor = doc?.calibration.anchors.find((item) => item.id === anchorId) ?? null;
  const enclosure = doc?.enclosures.find((item) => item.animalId === animalId) ?? null;
  const active = mode === "calibrate" ? anchor : enclosure;
  /** Live fit (same as visitors' phones): global fit + local bending, with each point's error. */
  const projection = useMemo(() => (doc ? projectionFor(doc) : null), [doc]);
  const fitById = useMemo(() => new Map((projection?.fits ?? []).map((fit) => [fit.id, fit])), [projection]);

  useEffect(() => {
    setLatDraft(coordText(active?.lat ?? null));
    setLngDraft(coordText(active?.lng ?? null));
    setFieldError(null);
    setConfirmDelete(false);
  }, [mode, anchorId, animalId, active?.lat, active?.lng]);

  useEffect(() => {
    setNameDraft(anchor?.name ?? "");
    // Reload the name field when another point is selected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorId]);

  useEffect(() => {
    if (!enclosure) return;
    setNfcDraft(enclosure.nfcTagCode);
    setNoteDraft(enclosure.nfcNote ?? "");
    // Reload the field when the selected enclosure changes, not on every pin drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animalId, doc === null]);

  function commitFrom(recipe: (current: OffdayAdminMapDocument) => OffdayAdminMapDocument) {
    setDoc((current) => {
      if (!current) return current;
      const stamped = applyCalibration({ ...recipe(current), updatedAt: new Date().toISOString() });
      const parsed = offdayAdminMapSchema.safeParse(stamped);
      if (parsed.success) {
        saveAdminMap(window.localStorage, parsed.data);
        pendingDoc.current = parsed.data;
        schedulePush();
      } else {
        const issue = parsed.error.issues[0];
        setSync({ kind: "error", message: issue ? `${issue.path.join(".")}: ${issue.message}` : "invalid" });
      }
      return stamped;
    });
  }

  function updateAnchor(id: string, patch: Partial<CalibrationAnchor>) {
    commitFrom((current) => ({
      ...current,
      calibration: {
        ...current.calibration,
        anchors: current.calibration.anchors.map((item) =>
          item.id === id ? { ...item, ...patch, editedAt: new Date().toISOString() } : item
        ),
      },
    }));
  }

  function updateEnclosure(id: string, patch: Partial<AdminEnclosure>) {
    commitFrom((current) => ({
      ...current,
      enclosures: current.enclosures.map((item) =>
        item.animalId === id ? { ...item, ...patch, editedAt: new Date().toISOString() } : item
      ),
    }));
  }

  function onTap(point: { mapX: number; mapY: number }) {
    if (!doc) return;
    if (mode === "enclosures") {
      updateEnclosure(animalId, { mapX: point.mapX, mapY: point.mapY });
      return;
    }
    if (!placingAnchor && anchor) {
      updateAnchor(anchor.id, { mapX: point.mapX, mapY: point.mapY });
      return;
    }
    if (doc.calibration.anchors.length >= MAX_ANCHORS) {
      setNotice(tx(`${MAX_ANCHORS} anchors is the limit.`, `Tối đa ${MAX_ANCHORS} mốc.`));
      return;
    }
    const id = `anchor-${crypto.randomUUID()}`;
    commitFrom((current) => ({
      ...current,
      calibration: {
        ...current.calibration,
        anchors: [
          ...current.calibration.anchors,
          { id, mapX: point.mapX, mapY: point.mapY, lat: null, lng: null, accuracyMeters: null, samples: 0, editedAt: new Date().toISOString() },
        ],
      },
    }));
    setAnchorId(id);
    setPlacingAnchor(false);
  }

  function onPinMove(id: string, point: { mapX: number; mapY: number }) {
    if (!doc) return;
    if (id.startsWith("anchor-")) {
      setMode("calibrate");
      setAnchorId(id);
      setPlacingAnchor(false);
      updateAnchor(id, point);
      return;
    }
    setMode("enclosures");
    setAnimalId(id);
    updateEnclosure(id, point);
  }

  function onPinSelect(id: string) {
    if (id.startsWith("anchor-")) {
      setMode("calibrate");
      setAnchorId(id);
      setPlacingAnchor(false);
      return;
    }
    setMode("enclosures");
    setAnimalId(id);
  }

  function applyManualCoords() {
    if (!active) return;
    const latEmpty = latDraft.trim() === "";
    const lngEmpty = lngDraft.trim() === "";
    if (latEmpty && lngEmpty) {
      if (mode === "calibrate" && anchor) updateAnchor(anchor.id, { lat: null, lng: null, accuracyMeters: null, samples: 0 });
      if (mode === "enclosures" && enclosure) {
        updateEnclosure(enclosure.animalId, { lat: null, lng: null, accuracyMeters: null, samples: 0 });
      }
      setFieldError(null);
      return;
    }
    const lat = Number(latDraft);
    const lng = Number(lngDraft);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setFieldError(tx("Enter a latitude and longitude.", "Nhập vĩ độ và kinh độ."));
      return;
    }
    const unchanged = active.lat === lat && active.lng === lng;
    const patch = unchanged
      ? { lat, lng }
      : { lat, lng, accuracyMeters: null, samples: 0 };
    if (mode === "calibrate" && anchor) updateAnchor(anchor.id, patch);
    if (mode === "enclosures" && enclosure) updateEnclosure(enclosure.animalId, patch);
    setFieldError(null);
  }

  async function captureGps() {
    if (!active) {
      setNotice(tx("Tap the map first.", "Chạm bản đồ trước đã."));
      return;
    }
    const request = gpsRequest.current + 1;
    gpsRequest.current = request;
    setGpsBusy(true);
    setNotice(tx("Hold still while GPS averages.", "Đứng yên để GPS lấy trung bình."));
    const { readings, error } = await collectGeoReadings(samples, {
      onProgress: (done, total) => {
        if (gpsRequest.current === request) setGpsStep(`${done}/${total}`);
      },
    });
    if (gpsRequest.current !== request) return;
    setGpsBusy(false);
    setGpsStep(null);
    const fix = averageGeoReadings(readings);
    if (!fix) {
      setNotice(gpsErrorText(tx, error));
      return;
    }
    setLastFix(fix);
    const patch = {
      lat: fix.lat,
      lng: fix.lng,
      accuracyMeters: fix.accuracyMeters,
      samples: fix.samples,
    };
    if (mode === "calibrate" && anchor) updateAnchor(anchor.id, patch);
    if (mode === "enclosures" && enclosure) updateEnclosure(enclosure.animalId, patch);
    setNotice(
      error
        ? tx(`Saved ${fix.samples} readings.`, `Đã lưu ${fix.samples} lần đo.`)
        : tx("GPS saved.", "Đã lưu GPS.")
    );
  }

  /**
   * Field shortcut: stand somewhere recognisable, tap once. The anchor gets this spot's GPS and is
   * dropped where the current fit thinks it is; drag it to the right place on the drawing.
   */
  async function addAnchorHere() {
    if (!doc) return;
    if (doc.calibration.anchors.length >= MAX_ANCHORS) {
      setNotice(tx(`${MAX_ANCHORS} anchors is the limit.`, `Tối đa ${MAX_ANCHORS} mốc.`));
      return;
    }
    const request = gpsRequest.current + 1;
    gpsRequest.current = request;
    setGpsBusy(true);
    setNotice(tx("Hold still while GPS averages.", "Đứng yên để GPS lấy trung bình."));
    const { readings, error } = await collectGeoReadings(samples, {
      onProgress: (done, total) => {
        if (gpsRequest.current === request) setGpsStep(`${done}/${total}`);
      },
    });
    if (gpsRequest.current !== request) return;
    setGpsBusy(false);
    setGpsStep(null);
    const fix = averageGeoReadings(readings);
    if (!fix) {
      setNotice(gpsErrorText(tx, error));
      return;
    }
    setLastFix(fix);
    const guess = projection ? projectLatLng(projection, fix.lat, fix.lng) : { mapX: 50, mapY: 50 };
    const id = `anchor-${crypto.randomUUID()}`;
    commitFrom((current) => ({
      ...current,
      calibration: {
        ...current.calibration,
        anchors: [
          ...current.calibration.anchors,
          {
            id,
            mapX: Math.min(98, Math.max(2, guess.mapX)),
            mapY: Math.min(98, Math.max(2, guess.mapY)),
            lat: fix.lat,
            lng: fix.lng,
            accuracyMeters: fix.accuracyMeters,
            samples: fix.samples,
            editedAt: new Date().toISOString(),
          },
        ],
      },
    }));
    setMode("calibrate");
    setAnchorId(id);
    setPlacingAnchor(false);
    setNotice(
      tx(
        "Anchor added with your GPS. Now drag it (or tap the map) to the exact spot you are standing on.",
        "Đã thêm mốc với GPS chỗ bạn đứng. Giờ kéo mốc (hoặc chạm bản đồ) tới đúng chỗ bạn đang đứng trên tranh."
      )
    );
  }

  async function onPhoto(file: File) {
    if (!enclosure) return;
    const id = enclosure.animalId;
    setPhotoBusy(true);
    setNotice(tx("Uploading the photo…", "Đang tải ảnh lên…"));
    try {
      const blob = await shrinkPhoto(file);
      const form = new FormData();
      form.append("animalId", id);
      form.append("file", blob, `${id}.jpg`);
      const res = await fetch("/api/offday/photo", { method: "POST", body: form });
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string; detail?: string };
      if (!res.ok || !body.url) {
        setNotice(
          res.status === 503
            ? tx("Photo upload needs Supabase (service key) on this deployment.", "Tải ảnh cần cấu hình Supabase (service key) trên bản deploy này.")
            : res.status === 403
              ? tx("Sign in as a platform admin to upload.", "Đăng nhập tài khoản quản trị để tải ảnh.")
              : tx(`Upload failed. ${body.detail ?? body.error ?? ""}`, `Không tải được ảnh. ${body.detail ?? body.error ?? ""}`)
        );
        return;
      }
      updateEnclosure(id, { nfcPhotoUrl: body.url });
      setNotice(tx("Photo saved. Visitors see it on the map.", "Đã lưu ảnh. Khách sẽ thấy trên bản đồ."));
    } catch {
      setNotice(tx("Could not read that photo.", "Không đọc được ảnh này."));
    } finally {
      setPhotoBusy(false);
    }
  }

  /** Field shortcut: the enclosure nearest to the live GPS fix (by surveyed GPS, else by the map). */
  function selectNearest() {
    if (!doc || !liveFix) return;
    let best: { id: string; d: number } | null = null;
    for (const item of doc.enclosures) {
      let d: number | null = null;
      if (item.lat !== null && item.lng !== null) d = haversine(liveFix, { lat: item.lat, lng: item.lng });
      else if (projection) {
        const p = projectLatLng(projection, liveFix.lat, liveFix.lng);
        d = Math.hypot(p.mapX - item.mapX, p.mapY - item.mapY) * 10;
      }
      if (d !== null && (!best || d < best.d)) best = { id: item.animalId, d };
    }
    if (best) {
      setMode("enclosures");
      setAnimalId(best.id);
    } else setNotice(tx("Capture GPS at one enclosure first.", "Hãy lấy GPS ở một chuồng trước."));
  }

  function exportCsv() {
    if (!doc) return;
    const rows = [["animal_id", "name", "lat", "lng", "accuracy_m", "map_x", "map_y", "nfc_tag", "photo_url", "note"]];
    for (const item of doc.enclosures) {
      const listed = getAnimal(item.animalId);
      rows.push([
        item.animalId,
        listed?.name.vi ?? "",
        item.lat === null ? "" : round6(item.lat),
        item.lng === null ? "" : round6(item.lng),
        item.accuracyMeters === null ? "" : String(Math.round(item.accuracyMeters)),
        item.mapX.toFixed(2),
        item.mapY.toFixed(2),
        item.nfcTagCode,
        item.nfcPhotoUrl ?? "",
        (item.nfcNote ?? "").replace(/\s+/g, " "),
      ]);
    }
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "off-day-toa-do-chuong.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function removeAnchor() {
    if (!anchor) return;
    const id = anchor.id;
    commitFrom((current) => ({
      ...current,
      calibration: {
        ...current.calibration,
        anchors: current.calibration.anchors.filter((item) => item.id !== id),
        removed: [...(current.calibration.removed ?? []), id],
      },
    }));
    setAnchorId(null);
    setPlacingAnchor(true);
    setConfirmDelete(false);
  }

  function restoreCell() {
    const animal = getAnimal(animalId);
    if (!animal) return;
    updateEnclosure(animalId, { mapX: animal.cell.x, mapY: animal.cell.y });
  }

  function snapToGps() {
    if (!projection || !enclosure || enclosure.lat === null || enclosure.lng === null) return;
    const predicted = latLngToMapPercent(projection, enclosure.lat, enclosure.lng);
    if (predicted.mapX < 0 || predicted.mapX > 100 || predicted.mapY < 0 || predicted.mapY > 100) {
      setNotice(tx("That GPS fix falls outside the drawing.", "Điểm GPS này nằm ngoài tranh."));
      return;
    }
    updateEnclosure(enclosure.animalId, predicted);
  }

  async function onImport(file: File) {
    const parsed = parseAdminMapJson(await file.text());
    if (!parsed.ok) {
      setNotice(tx(`Could not import. ${parsed.error}`, `Không nhập được. ${parsed.error}`));
      return;
    }
    // Imported points count as the latest edits, so they win when merged with the shared copy.
    const stamp = new Date().toISOString();
    commitFrom(() => ({
      ...parsed.document,
      calibration: {
        ...parsed.document.calibration,
        anchors: parsed.document.calibration.anchors.map((item) => ({ ...item, editedAt: stamp })),
      },
      enclosures: parsed.document.enclosures.map((item) => ({ ...item, editedAt: stamp })),
    }));
    setAnchorId(parsed.document.calibration.anchors[0]?.id ?? null);
    setNfcDraft(parsed.document.enclosures.find((item) => item.animalId === animalId)?.nfcTagCode ?? "");
    setNotice(tx("Map imported.", "Đã nhập bản đồ."));
  }

  function onExport() {
    if (!doc) return;
    const blob = new Blob([serializeAdminMap(doc)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "off-day-thao-cam-vien.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  const pins = useMemo<IllustratedPin[]>(() => {
    if (!doc) return [];
    const anchors: IllustratedPin[] = doc.calibration.anchors.map((item, index) => ({
      id: item.id,
      mapX: item.mapX,
      mapY: item.mapY,
      name: item.name || tx(`Anchor ${index + 1}`, `Mốc ${index + 1}`),
      badge: String(index + 1),
      kind: "anchor",
      selected: mode === "calibrate" && item.id === anchorId,
      complete: item.lat !== null && item.lng !== null,
    }));
    const enclosures: IllustratedPin[] = doc.enclosures.map((item) => {
      const animal = getAnimal(item.animalId);
      return {
        id: item.animalId,
        mapX: item.mapX,
        mapY: item.mapY,
        name: animal ? (tx(animal.name.en, animal.name.vi)) : item.animalId,
        badge: animal?.emoji ?? "•",
        kind: "enclosure",
        selected: mode === "enclosures" && item.animalId === animalId,
        complete: item.lat !== null && item.lng !== null && item.nfcTagCode.length > 0,
      };
    });
    return mode === "calibrate" ? [...enclosures, ...anchors] : [...anchors, ...enclosures];
  }, [doc, mode, anchorId, animalId, tx]);

  // Where each online phone has walked since this page opened (kept in memory only).
  const peerTrails = useRef(new Map<string, { lat: number; lng: number; t: number }[]>());
  const others = useMemo(() => {
    for (const peer of peers) {
      const list = peerTrails.current.get(peer.id) ?? [];
      const last = list[list.length - 1];
      if (!last || last.t !== peer.t) list.push({ lat: peer.lat, lng: peer.lng, t: peer.t });
      peerTrails.current.set(peer.id, list.slice(-240));
    }
    if (!projection) return [];
    return peers.flatMap((peer) => {
      const raw = projectLatLng(projection, peer.lat, peer.lng);
      const p = { ...pinToEdge(raw), outside: isOutside(raw) };
      const trail = (peerTrails.current.get(peer.id) ?? []).flatMap((q) => {
        const at = clampToMap(projectLatLng(projection, q.lat, q.lng));
        return at ? [at] : [];
      });
      return [{ id: peer.id, name: peer.name, ...p, trail }];
    });
  }, [peers, projection]);

  const trackLines = useMemo(() => {
    if (!projection) return [];
    const lines: { id: string; color: string; points: { mapX: number; mapY: number }[] }[] = [];
    const add = (id: string, color: string, points: readonly TrackPoint[]) => {
      const mapped = points.flatMap((p) => {
        const at = clampToMap(projectLatLng(projection, p.lat, p.lng));
        return at ? [at] : [];
      });
      if (mapped.length > 1) lines.push({ id, color, points: mapped });
    };
    (logs ?? []).forEach((log, index) => {
      const id = `${log.source}-${log.userId}-${log.startedAt}`;
      if (!hiddenLogs.has(id)) add(id, LOG_COLORS[index % LOG_COLORS.length]!, log.points);
    });
    if (myLog && followGps) add("me", "#111", myLog.points);
    return lines;
  }, [projection, logs, hiddenLogs, myLog, followGps]);

  /** Online people and the enclosure each one is at / nearest to. */
  const peopleNear = useMemo(() => {
    if (!doc) return [];
    return peers.map((peer) => {
      let best: { id: string; m: number } | null = null;
      for (const item of doc.enclosures) {
        let m: number | null = null;
        if (item.lat !== null && item.lng !== null) m = haversine(peer, { lat: item.lat, lng: item.lng });
        else if (projection) {
          const p = projectLatLng(projection, peer.lat, peer.lng);
          m = Math.hypot(p.mapX - item.mapX, ((p.mapY - item.mapY) * 1085) / 1715) * (projection.metersPerPercent ?? 0);
        }
        if (m !== null && (!best || m < best.m)) best = { id: item.animalId, m };
      }
      return { peer, near: best };
    });
  }, [peers, doc, projection]);

  const predicted = useMemo(() => {
    if (!projection || !enclosure || enclosure.lat === null || enclosure.lng === null) return null;
    // Global fit only (no local bending), so it shows how far this pin disagrees with the others.
    return latLngToMapPercent(projection, enclosure.lat, enclosure.lng);
  }, [projection, enclosure]);

  /** Your dot: pinned to the edge when the fit puts it off the drawing (or in the middle before any fit). */
  const youAt = useMemo(() => {
    const at = liveFix ?? lastFix;
    if (!at) return null;
    if (!projection) return { point: { mapX: 50, mapY: 50 }, outside: true };
    const raw = projectLatLng(projection, at.lat, at.lng);
    return { point: pinToEdge(raw), outside: isOutside(raw) };
  }, [projection, lastFix, liveFix]);
  const you = youAt?.point ?? null;

  /** Dragged "you" to the right spot: that spot + this GPS fix becomes a new calibration anchor. */
  function onYouDrop(point: { mapX: number; mapY: number }) {
    const at = liveFix ?? (lastFix ? { lat: lastFix.lat, lng: lastFix.lng, acc: lastFix.accuracyMeters } : null);
    if (!doc || !at) return;
    if (doc.calibration.anchors.length >= MAX_ANCHORS) {
      setNotice(tx(`${MAX_ANCHORS} anchors is the limit.`, `Tối đa ${MAX_ANCHORS} mốc.`));
      return;
    }
    const id = `anchor-${crypto.randomUUID()}`;
    commitFrom((current) => ({
      ...current,
      calibration: {
        ...current.calibration,
        anchors: [
          ...current.calibration.anchors,
          {
            id,
            mapX: Math.min(100, Math.max(0, point.mapX)),
            mapY: Math.min(100, Math.max(0, point.mapY)),
            lat: at.lat,
            lng: at.lng,
            accuracyMeters: Math.round(at.acc),
            samples: 1,
            editedAt: new Date().toISOString(),
          },
        ],
      },
    }));
    setMode("calibrate");
    setAnchorId(id);
    setPlacingAnchor(false);
    setNotice(
      tx(
        `Anchor added where you dropped yourself (GPS ±${Math.round(at.acc)} m). The map refits around it.`,
        `Đã thêm mốc tại chỗ anh kéo tới (GPS ±${Math.round(at.acc)} m). Bản đồ tự căn lại quanh mốc này.`
      )
    );
  }

  if (!doc || !enclosure) {
    return <p className="font-be text-[17px] text-[#111]">{tx("Opening the map…", "Đang mở bản đồ…")}</p>;
  }

  const fixes = calibrationFixCount(doc);
  const readyEnclosures = doc.enclosures.filter(
    (item) => item.lat !== null && item.lng !== null && item.nfcTagCode.length > 0
  ).length;
  const status =
    mode === "calibrate"
      ? calibrationLabel(tx, fixes, projection)
      : tx(`${readyEnclosures} of ${ANIMALS.length} enclosures ready`, `${readyEnclosures}/${ANIMALS.length} chuồng đã đủ`);
  const accuracyLabel = liveFix
    ? tx(`Live ±${Math.round(liveFix.acc)} m`, `Trực tiếp ±${Math.round(liveFix.acc)} m`)
    : lastFix
      ? `±${Math.round(lastFix.accuracyMeters)} m · ${lastFix.samples}`
      : null;
  const gpsLabel = gpsBusy
    ? tx(`Reading ${gpsStep ?? "…"}`, `Đang đo ${gpsStep ?? "…"}`)
    : tx("Use my GPS", "Dùng GPS của tôi");
  const animal = getAnimal(enclosure.animalId);
  const anchorIndex = anchor ? doc.calibration.anchors.findIndex((item) => item.id === anchor.id) + 1 : 0;
  const enclosureFit = fitById.get(enclosure.animalId) ?? null;

  return (
    <div data-testid="offday-map-admin" className="font-be text-[#111] md:flex md:h-[calc(100dvh-6.5rem)] md:flex-col">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#555]">Off Day</p>
          <h1 className="font-gouache text-[28px] font-extrabold leading-none">Summit Your Drawing</h1>
          <p className="mt-1 text-[15px] text-[#555]">
            {tx(
              "Thảo Cầm Viên · at each enclosure: capture GPS, photo of the NFC spot, NFC code. Saved for every visitor.",
              "Thảo Cầm Viên · tại mỗi chuồng: lấy GPS, chụp chỗ dán NFC, nhập mã NFC. Lưu chung cho mọi khách."
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {liveConnected ? (
            <span data-testid="offday-live" className="rounded-full border-[1.5px] border-[#111] px-3 py-1 text-[13px] font-semibold">
              {tx(`${peers.length} live`, `${peers.length} người đang online`)}
              {peers.length > others.length ? tx(" (map not fitted)", " (bản đồ chưa căn)") : ""}
            </span>
          ) : null}
          <span data-testid="offday-sync" className={`rounded-full border-[1.5px] px-3 py-1 text-[13px] font-semibold ${sync.kind === "error" ? "border-[#8a1c1c] text-[#8a1c1c]" : "border-[#111]"}`}>
            {syncLabel(tx, sync)}
          </span>
          <button
            type="button"
            aria-pressed={followGps}
            data-testid="offday-follow"
            onClick={() => {
              if (!followGps && navigator.geolocation) {
                // Ask from the tap itself: iOS Safari shows the permission prompt reliably only here.
                setNotice(tx("Finding your position…", "Đang tìm vị trí…"));
                navigator.geolocation.getCurrentPosition(
                  (position) => {
                    setLiveFix({ lat: position.coords.latitude, lng: position.coords.longitude, acc: position.coords.accuracy });
                    setNotice(
                      projection
                        ? null
                        : tx(
                            "GPS is on. The dot shows on the map once 2 spread-out points have GPS.",
                            "Đã có GPS. Chấm vị trí sẽ hiện trên bản đồ khi có 2 điểm GPS nằm xa nhau (mốc hoặc chuồng)."
                          )
                    );
                  },
                  (error) => {
                    setNotice(gpsErrorText(tx, error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "unavailable"));
                  },
                  { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
                );
              }
              setFollowGps((on) => !on);
              if (followGps) setLiveFix(null);
            }}
            className={followGps ? primaryButton : quietButton}
          >
            {followGps ? tx("GPS on", "Đang theo GPS") : tx("Field mode", "Ra thực địa")}
          </button>
          {followGps && liveFix ? (
            <button type="button" onClick={selectNearest} className={quietButton}>
              {tx("Nearest enclosure", "Chuồng gần nhất")}
            </button>
          ) : null}
          <a
            href="/api/offday/report"
            target="_blank"
            rel="noreferrer"
            data-testid="offday-report"
            className={quietButton}
          >
            {tx("Today's report (PDF)", "Báo cáo hôm nay (PDF)")}
          </a>
          <button
            type="button"
            data-testid="offday-tracklog"
            aria-pressed={logs !== null}
            onClick={() => (logs === null ? void loadLogs() : setLogs(null))}
            className={logs !== null ? primaryButton : quietButton}
          >
            {logsBusy ? tx("Loading…", "Đang tải…") : tx("Tracklogs", "Tracklog")}
          </button>
          <button type="button" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable} className={quietButton}>
            {tx("Coordinates", "Bảng toạ độ")}
          </button>
          <button type="button" data-testid="offday-import" onClick={() => fileRef.current?.click()} className={quietButton}>
            {tx("Import", "Nhập")}
          </button>
          <button type="button" data-testid="offday-export" onClick={onExport} className={quietButton}>
            {tx("Export", "Xuất")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void onImport(file);
            }}
          />
        </div>
      </header>

      {peopleNear.length ? (
        <section data-testid="offday-people" className="mb-3 rounded-[18px] border-[1.5px] border-[#111] bg-white px-3 py-2">
          <h2 className="text-[13px] font-bold uppercase tracking-wide text-[#555]">{tx("Live now", "Đang đi trong sở thú")}</h2>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[15px]">
            {peopleNear.map(({ peer, near }) => {
              const listed = near ? getAnimal(near.id) : null;
              const secs = Math.max(0, Math.round((Date.now() - peer.t) / 1000));
              return (
                <li key={peer.id}>
                  <span className="font-semibold">{peer.name || "?"}</span>
                  {listed && near
                    ? near.m <= 25
                      ? tx(` · at ${listed.emoji} ${listed.name.en}`, ` · đang ở ${listed.emoji} ${listed.name.vi}`)
                      : tx(` · ${Math.round(near.m)} m from ${listed.emoji} ${listed.name.en}`, ` · cách ${listed.emoji} ${listed.name.vi} ${Math.round(near.m)} m`)
                    : ""}
                  <span className="text-[13px] text-[#555]"> · {secs}s</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {sync.kind === "local" || sync.kind === "error" ? (
        <p role="alert" data-testid="offday-not-shared" className="mb-3 rounded-2xl border-[1.5px] border-[#8a1c1c] bg-[#fff0f0] px-3 py-2 text-[15px] font-semibold text-[#8a1c1c]">
          {tx(
            "Visitors do not see this map yet: it is only on this device. Saving needs a platform admin account and SUPABASE_SERVICE_ROLE_KEY on the deployment.",
            "Khách CHƯA thấy bản này: nó chỉ đang lưu trên máy này. Lưu chung cần đăng nhập đúng tài khoản admin và có SUPABASE_SERVICE_ROLE_KEY trên Vercel."
          )}
          <button
            type="button"
            data-testid="offday-push-local"
            onClick={() => {
              pendingDoc.current = doc;
              void pushNow();
            }}
            className={`${quietButton} ml-2 mt-2`}
          >
            {tx("Save this copy for everyone", "Lưu bản trên máy này cho mọi người")}
          </button>
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="mb-3 rounded-2xl border-[1.5px] border-[#111] bg-[#fffbe8] px-3 py-2 text-[15px]">
          {notice}
        </p>
      ) : null}

      {logs !== null ? (
        <section data-testid="offday-tracklog-panel" className="mb-3 rounded-[18px] border-[1.5px] border-[#111] bg-white px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold">
              {tx(`${logs.length} saved tracklogs`, `${logs.length} tracklog đã lưu`)}
            </h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void loadLogs()} className={quietButton}>
                {tx("Refresh", "Tải lại")}
              </button>
              <button
                type="button"
                onClick={() => download(`off-day-tracklog-${new Date().toISOString().slice(0, 10)}.gpx`, toGpx(logs, waypoints()), "application/gpx+xml")}
                className={quietButton}
              >
                {tx("Download GPX (with anchors)", "Tải GPX (kèm mốc)")}
              </button>
              <button
                type="button"
                onClick={() => download(`off-day-tracklog-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(logs), "text/csv")}
                className={quietButton}
              >
                {tx("Download CSV", "Tải CSV")}
              </button>
            </div>
          </div>
          <p className="mt-1 text-[13px] text-[#555]">
            {tx(
              "Every signed-in visitor's walk and your field-mode walks. Where the lines drift from the drawn paths, add an anchor there.",
              "Đường đi của mọi khách đã đăng nhập và của anh khi bật Ra thực địa. Chỗ nào đường lệch khỏi lối vẽ thì thêm mốc ở đó."
            )}
          </p>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-[14px]">
            {logs.map((log, index) => {
              const id = `${log.source}-${log.userId}-${log.startedAt}`;
              let meters = 0;
              for (let i = 1; i < log.points.length; i += 1) meters += haversine(log.points[i - 1]!, log.points[i]!);
              const hidden = hiddenLogs.has(id);
              return (
                <li key={id}>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!hidden}
                      onChange={() =>
                        setHiddenLogs((current) => {
                          const next = new Set(current);
                          if (next.has(id)) next.delete(id);
                          else next.add(id);
                          return next;
                        })
                      }
                    />
                    <span className="inline-block h-2 w-5 rounded" style={{ background: LOG_COLORS[index % LOG_COLORS.length] }} />
                    <span className="font-semibold">{log.name || log.email || "?"}</span>
                    <span className="text-[#555]">
                      {log.source === "admin" ? "admin · " : ""}
                      {new Date(log.startedAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })} ·{" "}
                      {(meters / 1000).toFixed(2)} km · {log.points.length} {tx("fixes", "điểm")}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {showTable ? (
        <section className="mb-3 overflow-x-auto rounded-[18px] border-[1.5px] border-[#111] bg-white" data-testid="offday-coords">
          <div className="flex items-center justify-between gap-2 px-3 pt-3">
            <h2 className="text-[17px] font-bold">{tx("Enclosure coordinates", "Toạ độ các chuồng")}</h2>
            <button type="button" onClick={exportCsv} className={quietButton}>
              {tx("Download CSV", "Tải CSV")}
            </button>
          </div>
          <table className="mt-2 w-full min-w-[640px] text-left text-[14px]">
            <thead className="text-[12px] uppercase tracking-wide text-[#555]">
              <tr>
                <th className="px-3 py-2">{tx("Enclosure", "Chuồng")}</th>
                <th className="px-3 py-2">{tx("Latitude", "Vĩ độ")}</th>
                <th className="px-3 py-2">{tx("Longitude", "Kinh độ")}</th>
                <th className="px-3 py-2">±m</th>
                <th className="px-3 py-2">NFC</th>
                <th className="px-3 py-2">{tx("Photo", "Ảnh")}</th>
                {liveFix ? <th className="px-3 py-2">{tx("From you", "Cách bạn")}</th> : null}
              </tr>
            </thead>
            <tbody>
              {doc.enclosures.map((item) => {
                const listed = getAnimal(item.animalId);
                return (
                  <tr
                    key={item.animalId}
                    className={`cursor-pointer border-t border-black/10 ${item.animalId === animalId && mode === "enclosures" ? "bg-[#fff3a6]" : ""}`}
                    onClick={() => {
                      setMode("enclosures");
                      setAnimalId(item.animalId);
                    }}
                  >
                    <td className="px-3 py-2 font-semibold">
                      {listed?.emoji} {listed ? tx(listed.name.en, listed.name.vi) : item.animalId}
                    </td>
                    <td className="px-3 py-2 font-mono">{coordText(item.lat) || "—"}</td>
                    <td className="px-3 py-2 font-mono">{coordText(item.lng) || "—"}</td>
                    <td className="px-3 py-2">{item.accuracyMeters === null ? "—" : Math.round(item.accuracyMeters)}</td>
                    <td className="px-3 py-2 font-mono">{item.nfcTagCode || "—"}</td>
                    <td className="px-3 py-2">{item.nfcPhotoUrl ? "✓" : "—"}</td>
                    {liveFix ? (
                      <td className="px-3 py-2">
                        {item.lat !== null && item.lng !== null ? `${Math.round(haversine(liveFix, { lat: item.lat, lng: item.lng }))} m` : "—"}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : null}

      <div className="grid gap-3 md:min-h-0 md:flex-1 md:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="flex h-[52vh] min-h-[280px] flex-col md:h-auto md:min-h-0">
          <div className="min-h-0 flex-1 overflow-hidden rounded-[18px] border-[1.5px] border-[#111] bg-white">
            <IllustratedMap
              pins={pins}
              ghost={
                mode === "enclosures" && predicted && predicted.mapX >= 0 && predicted.mapX <= 100 && predicted.mapY >= 0 && predicted.mapY <= 100
                  ? predicted
                  : null
              }
              you={you}
              youOutside={youAt?.outside ?? false}
              onYouDrop={onYouDrop}
              youDragLabel={
                youAt?.outside
                  ? tx("Off the map: drag me to where I stand", "Ngoài bản đồ: kéo tôi về đúng chỗ")
                  : tx("Drag me to where I really stand", "Kéo tôi về đúng chỗ đang đứng")
              }
              others={others}
              tracks={trackLines}
              onTap={onTap}
              onPinMove={onPinMove}
              onPinSelect={onPinSelect}
              gpsLabel={gpsLabel}
              gpsDisabled={gpsBusy || (mode === "calibrate" && !anchor)}
              onGps={() => void captureGps()}
              accuracyLabel={accuracyLabel}
              statusLabel={status}
              zoomInLabel={tx("Zoom in", "Phóng to")}
              zoomOutLabel={tx("Zoom out", "Thu nhỏ")}
              fitLabel={tx("Fit map", "Vừa bản đồ")}
            />
          </div>
          <p className="mt-1 text-[11px] text-[#555]">© OpenStreetMap contributors</p>
        </div>

        <aside className="space-y-3 md:min-h-0 md:overflow-y-auto md:pr-1">
          <div className="grid grid-cols-2 gap-2" role="tablist">
            <button type="button" role="tab" aria-selected={mode === "calibrate"} data-testid="offday-mode-calibrate" onClick={() => setMode("calibrate")} className={mode === "calibrate" ? primaryButton : quietButton}>
              {tx("Calibrate", "Hiệu chuẩn")}
            </button>
            <button type="button" role="tab" aria-selected={mode === "enclosures"} data-testid="offday-mode-enclosures" onClick={() => setMode("enclosures")} className={mode === "enclosures" ? primaryButton : quietButton}>
              {tx("Enclosures", "Chuồng")}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#555]">{tx("Readings to average", "Số lần đo để lấy trung bình")}</span>
            <div className="flex gap-1">
              {[1, 3, 5].map((count) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={samples === count}
                  onClick={() => setSamples(count)}
                  className={`grid h-11 w-11 place-items-center rounded-full border-[1.5px] border-[#111] text-[15px] font-bold ${samples === count ? "bg-[#fff3a6]" : "bg-white"}`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          {mode === "calibrate" ? (
            <section className="space-y-3" data-testid="offday-anchor-list">
              <p className="text-[15px] leading-snug">
                {tx(
                  "Points you can stand on, spread across the zoo, each with its GPS. Enclosures with GPS count too: two far-apart points start the map, more points make it closer.",
                  "Các chỗ đứng được, rải khắp sở thú, mỗi chỗ có GPS. Chuồng đã có GPS cũng được tính: 2 điểm xa nhau là bản đồ chạy được, càng nhiều điểm càng khớp."
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="offday-anchor-here"
                  disabled={gpsBusy}
                  onClick={() => void addAnchorHere()}
                  className={primaryButton}
                >
                  {gpsBusy ? tx(`Reading ${gpsStep ?? "…"}`, `Đang đo ${gpsStep ?? "…"}`) : tx("Add anchor where I stand", "Thêm mốc tại chỗ tôi đứng")}
                </button>
                <button type="button" onClick={() => { setAnchorId(null); setPlacingAnchor(true); }} className={quietButton}>
                  {tx("Add anchor by tapping", "Thêm mốc bằng cách chạm")}
                </button>
              </div>
              <p className="text-[13px] text-[#555]">
                {tx(
                  `${doc.calibration.anchors.length}/${MAX_ANCHORS} anchors. More anchors where the track drifts = a closer map there. A red point disagrees with the others and is left out: re-take its GPS or move it.`,
                  `${doc.calibration.anchors.length}/${MAX_ANCHORS} mốc. Chỗ nào track bị lệch thì thêm mốc ở đó, bản đồ sẽ khớp hơn quanh chỗ đó. Điểm màu đỏ là lệch hẳn so với các điểm khác nên bị bỏ qua: đo lại GPS hoặc kéo lại vị trí.`
                )}
              </p>
              <ul className="space-y-2">
                {doc.calibration.anchors.map((item, index) => {
                  const selected = item.id === anchorId;
                  const done = item.lat !== null && item.lng !== null;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => { setAnchorId(item.id); setPlacingAnchor(false); }}
                        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border-[1.5px] border-[#111] px-3 text-left text-[15px] font-semibold ${selected ? "bg-[#fff3a6]" : "bg-white"}`}
                      >
                        <span className="truncate">
                          {tx(`Anchor ${index + 1}`, `Mốc ${index + 1}`)}
                          {item.name ? ` · ${item.name}` : ""}
                        </span>
                        <span className={`text-[13px] font-medium ${fitById.get(item.id)?.ignored ? "text-[#8a1c1c]" : "text-[#555]"}`}>
                          {fitById.get(item.id)
                            ? fitText(tx, fitById.get(item.id)!)
                            : done && item.accuracyMeters !== null
                            ? `±${Math.round(item.accuracyMeters)} m`
                            : done
                              ? tx("GPS typed", "Đã nhập GPS")
                              : tx("Needs GPS", "Cần GPS")}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {anchor ? (
                <label className="block">
                  <span className="mb-1 block text-[13px] font-semibold text-[#555]">
                    {tx("Name (shown on every visitor's map)", "Tên điểm (hiện trên bản đồ của mọi khách)")}
                  </span>
                  <input
                    data-testid="offday-anchor-name"
                    value={nameDraft}
                    maxLength={60}
                    placeholder={tx("e.g. Gate 2, Toilet, Café — empty = hidden", "vd. Cổng 2, Nhà vệ sinh, Quán nước. Để trống = không hiện")}
                    onChange={(event) => setNameDraft(event.target.value)}
                    onBlur={() => {
                      const value = nameDraft.trim();
                      if (value !== (anchor.name ?? "")) updateAnchor(anchor.id, { name: value || undefined });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") (event.target as HTMLInputElement).blur();
                    }}
                    className={inputClass}
                  />
                </label>
              ) : null}
              {anchor ? (
                <CoordinateFields
                  title={tx(`Anchor ${anchorIndex}`, `Mốc ${anchorIndex}`)}
                  latDraft={latDraft}
                  lngDraft={lngDraft}
                  onLat={setLatDraft}
                  onLng={setLngDraft}
                  onBlur={applyManualCoords}
                  error={fieldError}
                  latLabel={tx("Latitude", "Vĩ độ")}
                  lngLabel={tx("Longitude", "Kinh độ")}
                  accuracy={
                    anchor.accuracyMeters !== null
                      ? tx(
                          `±${Math.round(anchor.accuracyMeters)} m · ${anchor.samples} readings`,
                          `±${Math.round(anchor.accuracyMeters)} m · ${anchor.samples} lần đo`
                        )
                      : null
                  }
                />
              ) : (
                <p className="text-[15px] text-[#555]">{tx("The next tap drops a new anchor.", "Lần chạm tới sẽ thả một mốc mới.")}</p>
              )}
              {anchor && !confirmDelete ? (
                <button type="button" onClick={() => setConfirmDelete(true)} className={dangerButton}>
                  {tx("Delete anchor", "Xóa mốc")}
                </button>
              ) : null}
              {anchor && confirmDelete ? (
                <div className="flex gap-2">
                  <button type="button" onClick={removeAnchor} className={dangerButton}>
                    {tx("Delete", "Xóa")}
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className={quietButton}>
                    {tx("Keep", "Giữ")}
                  </button>
                </div>
              ) : null}
            </section>
          ) : (
            <section className="space-y-3" data-testid="offday-enclosure-list">
              <p className="text-[15px] leading-snug">
                {tx(
                  "Pins start on the drawn cells. Stand at the enclosure, capture GPS, and enter the NFC code.",
                  "Ghim nằm sẵn trên ô vẽ. Đứng tại chuồng, lấy GPS, rồi nhập mã NFC."
                )}
              </p>
              <ul className="space-y-2">
                {doc.enclosures.map((item) => {
                  const listed = getAnimal(item.animalId);
                  const selected = item.animalId === animalId;
                  const done = item.lat !== null && item.lng !== null && item.nfcTagCode.length > 0;
                  return (
                    <li key={item.animalId}>
                      <button
                        type="button"
                        data-testid={`enclosure-${item.animalId}`}
                        aria-pressed={selected}
                        onClick={() => setAnimalId(item.animalId)}
                        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border-[1.5px] border-[#111] px-3 text-left ${selected ? "bg-[#fff3a6]" : "bg-white"}`}
                      >
                        <span className="truncate text-[15px] font-semibold">
                          <span aria-hidden="true" className="mr-1">{listed?.emoji}</span>
                          {listed ? tx(listed.name.en, listed.name.vi) : item.animalId}
                        </span>
                        <span className="shrink-0 text-[13px] font-medium text-[#555]">
                          {done ? tx("Ready", "Xong") : tx("Needs GPS or NFC", "Cần GPS hoặc NFC")}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {animal ? (
                <div className="space-y-3 rounded-[18px] border-[1.5px] border-[#111] bg-white p-3">
                  <h2 className="font-gouache text-[22px] font-bold">{tx(animal.name.en, animal.name.vi)}</h2>
                  <p className="text-[15px]">
                    {tx("The NFC tag opens", "Thẻ NFC mở")}{" "}
                    <a className="font-semibold underline" href={`/?tag=${animal.id}`}>
                      /?tag={animal.id}
                    </a>
                  </p>
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-[#555]">{tx("NFC tag code", "Mã thẻ NFC")}</span>
                    <input
                      data-testid="offday-nfc"
                      value={nfcDraft}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      onChange={(event) => setNfcDraft(event.target.value.trim())}
                      onBlur={() => {
                        const value = nfcDraft.trim();
                        if (value !== "" && !/^[a-zA-Z0-9_-]{6,64}$/.test(value)) {
                          setFieldError(
                            tx(
                              "Use 6–64 letters, numbers, hyphens, or underscores.",
                              "Dùng 6–64 chữ, số, gạch ngang hoặc gạch dưới."
                            )
                          );
                          return;
                        }
                        const duplicate = doc.enclosures.some(
                          (item) => item.animalId !== animal.id && item.nfcTagCode.toLowerCase() === value.toLowerCase() && value !== ""
                        );
                        if (duplicate) {
                          setFieldError(tx("That NFC code is already used.", "Mã NFC này đã được dùng."));
                          return;
                        }
                        updateEnclosure(animal.id, { nfcTagCode: value });
                        setFieldError(null);
                      }}
                      className={`${inputClass} font-mono`}
                    />
                  </label>
                  <CoordinateFields
                    title={tx("GPS at this enclosure", "GPS tại chuồng này")}
                    latDraft={latDraft}
                    lngDraft={lngDraft}
                    onLat={setLatDraft}
                    onLng={setLngDraft}
                    onBlur={applyManualCoords}
                    error={fieldError}
                    latLabel={tx("Latitude", "Vĩ độ")}
                    lngLabel={tx("Longitude", "Kinh độ")}
                    accuracy={
                      enclosure.accuracyMeters !== null
                        ? tx(
                            `±${Math.round(enclosure.accuracyMeters)} m · ${enclosure.samples} readings`,
                            `±${Math.round(enclosure.accuracyMeters)} m · ${enclosure.samples} lần đo`
                          )
                        : null
                    }
                  />
                  <div className="space-y-2" data-testid="offday-nfc-photo">
                    <h3 className="text-[15px] font-bold">{tx("Photo of the NFC spot", "Ảnh chỗ treo/dán NFC")}</h3>
                    {enclosure.nfcPhotoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={enclosure.nfcPhotoUrl} alt="" className="max-h-56 w-full rounded-2xl border-[1.5px] border-[#111] object-cover" />
                    ) : (
                      <p className="text-[13px] text-[#555]">
                        {tx("Visitors see this photo when they head to this enclosure.", "Khách thấy ảnh này khi được dẫn đường tới chuồng.")}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={photoBusy} onClick={() => photoRef.current?.click()} className={primaryButton}>
                        {photoBusy
                          ? tx("Uploading…", "Đang tải…")
                          : enclosure.nfcPhotoUrl
                            ? tx("Retake photo", "Chụp lại")
                            : tx("Take / upload photo", "Chụp / tải ảnh")}
                      </button>
                      {enclosure.nfcPhotoUrl ? (
                        <button type="button" onClick={() => updateEnclosure(enclosure.animalId, { nfcPhotoUrl: "" })} className={dangerButton}>
                          {tx("Remove", "Bỏ ảnh")}
                        </button>
                      ) : null}
                    </div>
                    <input
                      ref={photoRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void onPhoto(file);
                      }}
                    />
                    <label className="block">
                      <span className="mb-1 block text-[13px] font-semibold text-[#555]">
                        {tx("Field note (height, shade, landmark…)", "Ghi chú thực địa (độ cao, có mái che, mốc dễ thấy…)")}
                      </span>
                      <textarea
                        value={noteDraft}
                        maxLength={280}
                        rows={2}
                        onChange={(event) => setNoteDraft(event.target.value)}
                        onBlur={() => {
                          if (noteDraft !== (enclosure.nfcNote ?? "")) updateEnclosure(enclosure.animalId, { nfcNote: noteDraft.trim() });
                        }}
                        className="w-full rounded-2xl border-[1.5px] border-[#111] bg-white px-3 py-2 text-[15px] outline-none focus:bg-[#fffbe8]"
                      />
                    </label>
                  </div>
                  <p className="text-[13px] text-[#555]">
                    {tx(
                      `Cell ${enclosure.mapX.toFixed(1)}%, ${enclosure.mapY.toFixed(1)}%`,
                      `Ô ${enclosure.mapX.toFixed(1)}%, ${enclosure.mapY.toFixed(1)}%`
                    )}
                    {enclosureFit
                      ? ` · ${fitText(tx, enclosureFit)}`
                      : ""}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={restoreCell} className={quietButton}>
                      {tx("Use drawn cell", "Dùng ô đã vẽ")}
                    </button>
                    <button type="button" onClick={snapToGps} disabled={!predicted} className={quietButton}>
                      {tx("Move pin to GPS", "Đưa ghim theo GPS")}
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function CoordinateFields({
  title,
  latDraft,
  lngDraft,
  onLat,
  onLng,
  onBlur,
  error,
  latLabel,
  lngLabel,
  accuracy,
}: {
  title: string;
  latDraft: string;
  lngDraft: string;
  onLat: (value: string) => void;
  onLng: (value: string) => void;
  onBlur: () => void;
  error: string | null;
  latLabel: string;
  lngLabel: string;
  accuracy: string | null;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-[15px] font-bold">{title}</h3>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1 block text-[13px] font-semibold text-[#555]">{latLabel}</span>
          <input inputMode="decimal" value={latDraft} onChange={(event) => onLat(event.target.value)} onBlur={onBlur} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[13px] font-semibold text-[#555]">{lngLabel}</span>
          <input inputMode="decimal" value={lngDraft} onChange={(event) => onLng(event.target.value)} onBlur={onBlur} className={inputClass} />
        </label>
      </div>
      {accuracy ? <p className="text-[13px] font-semibold">{accuracy}</p> : null}
      {error ? <p className="text-[13px] font-semibold text-[#8a1c1c]">{error}</p> : null}
    </div>
  );
}

function calibrationLabel(
  tx: (en: string, vi: string) => string,
  fixes: number,
  projection: MapProjection | null
) {
  if (fixes < MIN_MAP_POINTS) {
    const left = MIN_MAP_POINTS - fixes;
    return tx(
      left === 1 ? "1 more GPS point (anchor or enclosure) to fit the map" : `${left} more GPS points (anchors or enclosures) to fit the map`,
      left === 1 ? "Cần thêm 1 điểm GPS (mốc hoặc chuồng) để khớp bản đồ" : `Cần thêm ${left} điểm GPS (mốc hoặc chuồng) để khớp bản đồ`
    );
  }
  if (!projection) {
    return tx(
      "The GPS points are too close together (or on one line). Spread them across the zoo.",
      "Các điểm GPS quá gần nhau (hoặc thẳng hàng). Hãy rải ra khắp sở thú."
    );
  }
  const meters = Math.round(projection.rmsPercent * (projection.metersPerPercent ?? 0));
  const ignored = projection.fits?.filter((fit) => fit.ignored).length ?? 0;
  return tx(
    `Ready · ~${meters} m off on average${ignored ? ` · ${ignored} point(s) left out` : ""}`,
    `Sẵn sàng · lệch trung bình ~${meters} m${ignored ? ` · bỏ qua ${ignored} điểm lệch` : ""}`
  );
}

function fitText(tx: (en: string, vi: string) => string, fit: ControlFit) {
  const m = Math.round(fit.errorMeters);
  return fit.ignored ? tx(`left out · ${m} m off`, `bị bỏ qua · lệch ${m} m`) : tx(`${m} m off`, `lệch ${m} m`);
}

function isOutside(point: { mapX: number; mapY: number }) {
  return point.mapX < 0 || point.mapX > 100 || point.mapY < 0 || point.mapY > 100;
}

/** Admin view: never hide a phone, pin it to the edge so it can be found (and dragged back). */
function pinToEdge(point: { mapX: number; mapY: number }) {
  return { mapX: Math.min(99, Math.max(1, point.mapX)), mapY: Math.min(99, Math.max(1, point.mapY)) };
}

/** Inside the drawing: clamp to the edge; far outside (left the zoo or a bad fix): hide. */
function clampToMap(point: { mapX: number; mapY: number }) {
  if (point.mapX < -15 || point.mapX > 115 || point.mapY < -15 || point.mapY > 115) return null;
  return { mapX: Math.min(100, Math.max(0, point.mapX)), mapY: Math.min(100, Math.max(0, point.mapY)) };
}

function gpsErrorText(tx: (en: string, vi: string) => string, error: GeoErrorCode | null) {
  if (error === "denied") {
    return tx("Location is off. You can type the coordinates.", "Định vị đang tắt. Bạn có thể nhập tọa độ.");
  }
  if (error === "timeout") return tx("The GPS fix took too long.", "GPS chờ quá lâu.");
  if (error === "unsupported") return tx("This browser has no GPS.", "Trình duyệt này không có GPS.");
  return tx("No GPS fix yet. Try again outdoors.", "Chưa có GPS. Thử lại ở ngoài trời.");
}

const quietButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border-[1.5px] border-[#111] bg-white px-4 text-[15px] font-bold text-[#111] disabled:opacity-40";
const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border-[1.5px] border-[#111] bg-[#fff3a6] px-4 text-[15px] font-bold text-[#111] shadow-[2px_2px_0_#111] active:translate-x-px active:translate-y-px active:shadow-[1px_1px_0_#111]";
const dangerButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border-[1.5px] border-[#111] bg-white px-4 text-[15px] font-bold text-[#8a1c1c]";

type SyncState =
  | { kind: "idle" }
  | { kind: "local" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string };

function syncLabel(tx: (en: string, vi: string) => string, sync: SyncState) {
  switch (sync.kind) {
    case "idle":
      return tx("Checking the shared map…", "Đang kiểm tra bản chung…");
    case "local":
      return tx("Saved on this device only", "Chỉ lưu trên máy này");
    case "saving":
      return tx("Saving…", "Đang lưu…");
    case "saved": {
      const at = new Date(sync.at);
      const time = Number.isNaN(at.getTime()) ? "" : at.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      return tx(`Shared with visitors ${time}`, `Đã lưu chung ${time}`);
    }
    case "error":
      return tx(`Not saved: ${sync.message}`, `Chưa lưu: ${sync.message}`);
  }
}

/** Phone photos are large: resize to 1600 px and re-encode as JPEG before upload. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
    const max = 1600;
    const k = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * k);
    canvas.height = Math.round(image.naturalHeight * k);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), "image/jpeg", 0.82));
  } finally {
    URL.revokeObjectURL(url);
  }
}
