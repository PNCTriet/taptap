"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { addFix, emptyTrack, loadTrack, saveTrack, type OffdayTrack } from "@/variants/op2/lib/offday/track";
import { uploadTrack } from "@/variants/op2/lib/offday/tracklog";

type WakeLockSentinelLike = { release: () => Promise<void> };

/**
 * Records the visit's GPS track while `active` (Strava-style). Starts a track on first use and
 * keeps adding to it across screens and reloads until `finish()`. Keeps the screen awake while
 * recording where the browser allows it, since a web page gets no GPS once the phone locks.
 */
export function useTrackRecorder(active: boolean) {
  const [track, setTrack] = useState<OffdayTrack | null>(null);
  const trackRef = useRef<OffdayTrack | null>(null);
  const lastSave = useRef(0);

  useEffect(() => {
    const loaded = loadTrack();
    trackRef.current = loaded;
    setTrack(loaded);
  }, []);

  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !navigator.geolocation) return;
    // Back on the map after the recap ("Phát lại"): keep walking on the same track.
    if (trackRef.current?.finishedAt) {
      trackRef.current = { ...trackRef.current, finishedAt: null };
      saveTrack(trackRef.current);
      setTrack(trackRef.current);
    }
    if (!trackRef.current) {
      trackRef.current = emptyTrack();
      saveTrack(trackRef.current);
      setTrack(trackRef.current);
    }
    const id = navigator.geolocation.watchPosition(
      (position) => {
        const current = trackRef.current;
        if (!current) return;
        const next = addFix(current, {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          acc: position.coords.accuracy,
          t: position.timestamp || Date.now(),
        });
        if (next === current) return;
        trackRef.current = next;
        setTrack(next);
        const now = Date.now();
        if (now - lastSave.current > 4000) {
          lastSave.current = now;
          saveTrack(next);
        }
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 }
    );

    let lock: WakeLockSentinelLike | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } };
    const requestLock = () => {
      if (document.visibilityState !== "visible" || !nav.wakeLock) return;
      nav.wakeLock.request("screen").then((l) => (lock = l)).catch(() => undefined);
    };
    requestLock();
    const onVisible = () => {
      if (document.visibilityState === "visible") requestLock();
      else if (trackRef.current) saveTrack(trackRef.current);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      navigator.geolocation.clearWatch(id);
      document.removeEventListener("visibilitychange", onVisible);
      if (trackRef.current) saveTrack(trackRef.current);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);

  // Tracklog on the server (signed-in visitors): every 30 s while it grows, when the page is hidden
  // and when the walk is finished, so the organisers keep every walk even if the phone is wiped.
  const uploaded = useRef<string>("");
  const upload = useCallback((keepalive = false) => {
    const current = trackRef.current;
    if (!current || current.points.length < 2) return;
    const key = `${current.startedAt}:${current.points.length}:${current.finishedAt ?? ""}`;
    if (key === uploaded.current) return;
    uploaded.current = key;
    void uploadTrack(
      { startedAt: current.startedAt, finishedAt: current.finishedAt, points: current.points, source: "visitor" },
      keepalive
    ).then((ok) => {
      if (!ok && uploaded.current === key) uploaded.current = "";
    });
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => upload(), 30_000);
    const onHide = () => {
      if (document.visibilityState === "hidden") upload(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [upload]);

  const finish = useCallback(() => {
    const current = trackRef.current;
    if (!current || current.finishedAt) return;
    const done = { ...current, finishedAt: Date.now() };
    trackRef.current = done;
    setTrack(done);
    saveTrack(done);
    upload(true);
  }, [upload]);

  const reset = useCallback(() => {
    trackRef.current = null;
    setTrack(null);
    saveTrack(null);
  }, []);

  return { track, finish, reset };
}
