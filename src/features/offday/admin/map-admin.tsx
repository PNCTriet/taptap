"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ANIMALS, FIRST_ANIMAL, getAnimal } from "@/data/offday/animals";
import { useTx } from "@/components/console/kit";
import { latLngToMapPercent } from "@/features/offday/admin/affine";
import { averageGeoReadings, collectGeoReadings, type AveragedFix, type GeoErrorCode } from "@/features/offday/admin/gps";
import { IllustratedMap, type IllustratedPin } from "@/features/offday/admin/map-stage";
import {
  applyCalibration,
  calibrationFixCount,
  offdayAdminMapSchema,
  parseAdminMapJson,
  serializeAdminMap,
  type AdminEnclosure,
  type CalibrationAnchor,
  type OffdayAdminMapDocument,
} from "@/features/offday/admin/schema";
import { loadAdminMap, saveAdminMap } from "@/features/offday/admin/storage";

type Mode = "calibrate" | "enclosures";

const inputClass =
  "min-h-11 w-full rounded-2xl border-[1.5px] border-[#111] bg-white px-3 text-[17px] text-[#111] outline-none focus:bg-[#fffbe8]";

function round6(value: number) {
  return String(Math.round(value * 1e6) / 1e6);
}

function coordText(value: number | null) {
  return value === null ? "" : round6(value);
}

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
  const gpsRequest = useRef(0);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const loaded = loadAdminMap(window.localStorage);
    setDoc(loaded.document);
    setNotice(loaded.warning);
  }, []);

  const anchor = doc?.calibration.anchors.find((item) => item.id === anchorId) ?? null;
  const enclosure = doc?.enclosures.find((item) => item.animalId === animalId) ?? null;
  const active = mode === "calibrate" ? anchor : enclosure;

  useEffect(() => {
    setLatDraft(coordText(active?.lat ?? null));
    setLngDraft(coordText(active?.lng ?? null));
    setFieldError(null);
    setConfirmDelete(false);
  }, [mode, anchorId, animalId, active?.lat, active?.lng]);

  useEffect(() => {
    if (!enclosure) return;
    setNfcDraft(enclosure.nfcTagCode);
    // Reload the field when the selected enclosure changes, not on every pin drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animalId, doc === null]);

  function commitFrom(recipe: (current: OffdayAdminMapDocument) => OffdayAdminMapDocument) {
    setDoc((current) => {
      if (!current) return current;
      const stamped = applyCalibration({ ...recipe(current), updatedAt: new Date().toISOString() });
      const parsed = offdayAdminMapSchema.safeParse(stamped);
      if (parsed.success) saveAdminMap(window.localStorage, parsed.data);
      return stamped;
    });
  }

  function updateAnchor(id: string, patch: Partial<CalibrationAnchor>) {
    commitFrom((current) => ({
      ...current,
      calibration: {
        ...current.calibration,
        anchors: current.calibration.anchors.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      },
    }));
  }

  function updateEnclosure(id: string, patch: Partial<AdminEnclosure>) {
    commitFrom((current) => ({
      ...current,
      enclosures: current.enclosures.map((item) => (item.animalId === id ? { ...item, ...patch } : item)),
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
    if (doc.calibration.anchors.length >= 12) {
      setNotice(tx("Twelve anchors is the limit.", "Tối đa 12 mốc."));
      return;
    }
    const id = `anchor-${crypto.randomUUID()}`;
    commitFrom((current) => ({
      ...current,
      calibration: {
        ...current.calibration,
        anchors: [
          ...current.calibration.anchors,
          { id, mapX: point.mapX, mapY: point.mapY, lat: null, lng: null, accuracyMeters: null, samples: 0 },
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

  function removeAnchor() {
    if (!anchor) return;
    const id = anchor.id;
    commitFrom((current) => ({
      ...current,
      calibration: {
        ...current.calibration,
        anchors: current.calibration.anchors.filter((item) => item.id !== id),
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
    if (!doc?.calibration.transform || !enclosure || enclosure.lat === null || enclosure.lng === null) return;
    const predicted = latLngToMapPercent(doc.calibration.transform, enclosure.lat, enclosure.lng);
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
    commitFrom(() => parsed.document);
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
      name: tx(`Anchor ${index + 1}`, `Mốc ${index + 1}`),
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

  const predicted = useMemo(() => {
    if (!doc?.calibration.transform || !enclosure || enclosure.lat === null || enclosure.lng === null) return null;
    return latLngToMapPercent(doc.calibration.transform, enclosure.lat, enclosure.lng);
  }, [doc, enclosure]);

  const you = useMemo(() => {
    if (!doc?.calibration.transform || !lastFix) return null;
    const point = latLngToMapPercent(doc.calibration.transform, lastFix.lat, lastFix.lng);
    if (point.mapX < -2 || point.mapX > 102 || point.mapY < -2 || point.mapY > 102) return null;
    return {
      mapX: Math.min(100, Math.max(0, point.mapX)),
      mapY: Math.min(100, Math.max(0, point.mapY)),
    };
  }, [doc, lastFix]);

  if (!doc || !enclosure) {
    return <p className="font-be text-[17px] text-[#111]">{tx("Opening the map…", "Đang mở bản đồ…")}</p>;
  }

  const fixes = calibrationFixCount(doc);
  const readyEnclosures = doc.enclosures.filter(
    (item) => item.lat !== null && item.lng !== null && item.nfcTagCode.length > 0
  ).length;
  const status =
    mode === "calibrate"
      ? calibrationLabel(tx, fixes, doc.calibration.transform?.rmsPercent ?? null)
      : tx(`${readyEnclosures} of ${ANIMALS.length} enclosures ready`, `${readyEnclosures}/${ANIMALS.length} chuồng đã đủ`);
  const accuracyLabel = lastFix
    ? `±${Math.round(lastFix.accuracyMeters)} m · ${lastFix.samples}`
    : null;
  const gpsLabel = gpsBusy
    ? tx(`Reading ${gpsStep ?? "…"}`, `Đang đo ${gpsStep ?? "…"}`)
    : tx("Use my GPS", "Dùng GPS của tôi");
  const animal = getAnimal(enclosure.animalId);
  const anchorIndex = anchor ? doc.calibration.anchors.findIndex((item) => item.id === anchor.id) + 1 : 0;
  const residual =
    predicted === null
      ? null
      : Math.hypot(predicted.mapX - enclosure.mapX, predicted.mapY - enclosure.mapY);

  return (
    <div data-testid="offday-map-admin" className="font-be text-[#111] md:flex md:h-[calc(100dvh-6.5rem)] md:flex-col">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#555]">Off Day</p>
          <h1 className="font-gouache text-[28px] font-extrabold leading-none">Summit Your Drawing</h1>
          <p className="mt-1 text-[15px] text-[#555]">
            {tx("Thảo Cầm Viên · calibrate, then pin each enclosure", "Thảo Cầm Viên · hiệu chuẩn, rồi ghim từng chuồng")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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

      {notice ? (
        <p role="status" className="mb-3 rounded-2xl border-[1.5px] border-[#111] bg-[#fffbe8] px-3 py-2 text-[15px]">
          {notice}
        </p>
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
                  "Tap three places you can stand on, spread across the zoo. Then capture GPS at each one.",
                  "Chạm ba chỗ đứng được, rải khắp sở thú. Rồi lấy GPS tại từng chỗ."
                )}
              </p>
              <button type="button" onClick={() => { setAnchorId(null); setPlacingAnchor(true); }} className={primaryButton}>
                {tx("Add anchor", "Thêm mốc")}
              </button>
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
                        <span>{tx(`Anchor ${index + 1}`, `Mốc ${index + 1}`)}</span>
                        <span className="text-[13px] font-medium text-[#555]">
                          {done && item.accuracyMeters !== null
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
                    <a className="font-semibold underline" href={`/offday?tag=${animal.id}`}>
                      /offday?tag={animal.id}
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
                  <p className="text-[13px] text-[#555]">
                    {tx(
                      `Cell ${enclosure.mapX.toFixed(1)}%, ${enclosure.mapY.toFixed(1)}%`,
                      `Ô ${enclosure.mapX.toFixed(1)}%, ${enclosure.mapY.toFixed(1)}%`
                    )}
                    {residual !== null ? ` · ${tx(`GPS is ${residual.toFixed(1)}% from the pin`, `GPS cách ghim ${residual.toFixed(1)}%`)}` : ""}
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
  rms: number | null
) {
  if (fixes < 3) {
    const left = 3 - fixes;
    return tx(
      left === 1 ? "1 more GPS anchor to fit the map" : `${left} more GPS anchors to fit the map`,
      left === 1 ? "Cần thêm 1 mốc GPS để khớp bản đồ" : `Cần thêm ${left} mốc GPS để khớp bản đồ`
    );
  }
  if (rms === null) {
    return tx("These anchors sit almost on one line. Spread them apart.", "Các mốc gần như thẳng hàng. Hãy rải ra.");
  }
  return tx(`Ready · residual ${rms.toFixed(1)}%`, `Sẵn sàng · lệch ${rms.toFixed(1)}%`);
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
