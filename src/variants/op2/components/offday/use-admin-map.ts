"use client";

import { useEffect, useState } from "react";
import { EMPTY_ADMIN_MAP, adminMapData, fetchSharedMapDocument, type AdminMapData } from "@/variants/op2/lib/offday/calibration";

/**
 * Calibration, enclosure GPS and NFC photos for the visitor map: only the shared document the
 * admin published (GET /api/offday/map). Visitors never calibrate and never read a copy kept in
 * their own browser, so every phone uses the admin's points. `ready` is false while loading.
 */
export function useAdminMap(): AdminMapData & { ready: boolean } {
  const [admin, setAdmin] = useState<AdminMapData>(EMPTY_ADMIN_MAP);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    const load = () =>
      fetchSharedMapDocument().then((doc) => {
        if (!live) return;
        setAdmin(doc ? adminMapData(doc) : EMPTY_ADMIN_MAP);
        setReady(true);
      });
    void load();
    // Pick up the admin's field edits without a reload (they calibrate on the same day).
    const id = window.setInterval(() => void load(), 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return { ...admin, ready };
}
