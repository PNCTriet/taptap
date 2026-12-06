"use client";

import { useEffect, useState } from "react";
import { ADMIN_MAP_STORAGE_KEY } from "@/features/offday/admin/schema";
import { EMPTY_ADMIN_MAP, adminMapData, fetchSharedMapDocument, loadAdminMap, type AdminMapData } from "@/lib/offday/calibration";

/**
 * Calibration, enclosure GPS and NFC photos for the visitor map. The shared document the admin
 * published wins; a copy in this browser (the admin's own phone) is used until it arrives.
 */
export function useAdminMap(): AdminMapData {
  const [admin, setAdmin] = useState<AdminMapData>(EMPTY_ADMIN_MAP);

  useEffect(() => {
    let live = true;
    let shared = false;
    setAdmin(loadAdminMap());
    void fetchSharedMapDocument().then((doc) => {
      if (!live || !doc) return;
      shared = true;
      setAdmin(adminMapData(doc));
    });
    const onStorage = (event: StorageEvent) => {
      if (shared) return;
      if (event.key === null || event.key === ADMIN_MAP_STORAGE_KEY) setAdmin(loadAdminMap());
    };
    window.addEventListener("storage", onStorage);
    return () => {
      live = false;
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return admin;
}
