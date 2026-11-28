"use client";

import { useCallback, useEffect, useState } from "react";

export type GeoStatus = "pending" | "live" | "denied" | "unavailable";

export function useGeolocation() {
  const [fix, setFix] = useState<{ lat: number; lng: number } | null>(null);
  const [status, setStatus] = useState<GeoStatus>("pending");

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (position) => {
        setFix({ lat: position.coords.latitude, lng: position.coords.longitude });
        setStatus("live");
      },
      (error) => {
        setStatus(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable");
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  return { fix, status };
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
