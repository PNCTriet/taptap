"use client";

import { useCallback, useEffect, useState } from "react";

export type GeoStatus = "pending" | "live" | "denied" | "unavailable";

export function useGeolocation() {
  const [fix, setFix] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [status, setStatus] = useState<GeoStatus>("pending");
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    const onFix = (position: GeolocationPosition) => {
      setFix({ lat: position.coords.latitude, lng: position.coords.longitude, acc: position.coords.accuracy });
      setStatus("live");
    };
    const onError = (error: GeolocationPositionError) => {
      // A timeout while the watch keeps running is not a failure; keep waiting.
      if (error.code === error.TIMEOUT) return;
      setStatus(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable");
    };
    const id = navigator.geolocation.watchPosition(onFix, onError, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [run]);

  /**
   * Ask again from a tap (the locate button). iOS Safari only shows the permission prompt
   * reliably from a user gesture, and a watch that failed earlier does not restart by itself.
   */
  const restart = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    setStatus((current) => (current === "live" ? current : "pending"));
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setFix({ lat: position.coords.latitude, lng: position.coords.longitude, acc: position.coords.accuracy });
        setStatus("live");
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) setStatus("denied");
        else if (error.code !== error.TIMEOUT) setStatus("unavailable");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    setRun((n) => n + 1);
  }, []);

  return { fix, status, restart };
}

function headingFrom(event: DeviceOrientationEvent): number | null {
  const webkit = event as DeviceOrientationEvent & { webkitCompassHeading?: number };
  if (typeof webkit.webkitCompassHeading === "number" && Number.isFinite(webkit.webkitCompassHeading)) {
    return webkit.webkitCompassHeading;
  }
  if (typeof event.alpha === "number" && Number.isFinite(event.alpha)) {
    return (360 - event.alpha) % 360;
  }
  return null;
}

export function useHeading() {
  const [heading, setHeading] = useState<number | null>(null);
  const [needsGesture, setNeedsGesture] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    const onOrient = (event: Event) => {
      const next = headingFrom(event as DeviceOrientationEvent);
      if (next != null) setHeading(next);
    };
    window.addEventListener("deviceorientationabsolute", onOrient, true);
    window.addEventListener("deviceorientation", onOrient);
    const orientation = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<string>;
    };
    if (typeof orientation?.requestPermission === "function") setNeedsGesture(true);
    return () => {
      window.removeEventListener("deviceorientationabsolute", onOrient, true);
      window.removeEventListener("deviceorientation", onOrient);
    };
  }, []);

  const request = useCallback(async () => {
    const orientation = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<string>;
    };
    if (typeof orientation?.requestPermission !== "function") {
      setNeedsGesture(false);
      return;
    }
    try {
      const result = await orientation.requestPermission();
      setNeedsGesture(false);
      setDenied(result !== "granted");
      if (result !== "granted") setHeading(null);
    } catch {
      setNeedsGesture(false);
      setHeading(null);
    }
  }, []);

  return { heading, needsGesture, denied, request };
}
