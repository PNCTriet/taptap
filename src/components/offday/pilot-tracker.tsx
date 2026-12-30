"use client";

import { useLayoutEffect } from "react";
import { startPilotClient } from "@/lib/offday/pilot-track";

/** Invisible: binds the pilot cookie and records measurement events. */
export function PilotTracker() {
  useLayoutEffect(() => startPilotClient(), []);
  return null;
}
