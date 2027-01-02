/**
 * Which version this phone shows during Pilot 01.
 * Group B, and anyone outside the pilot, gets the station templates and the wrap.
 * Group A keeps the version before them: three filters, recap opening on the map.
 */
import { parsePilotGroup, type PilotGroup } from "@/lib/offday/pilot";

export const PILOT_GROUP_KEY = "taptap_offday_pilot_group_v1";

/** Kept on the phone so station tags, which carry no group, still open the right version. */
export function rememberPilotGroup(raw: unknown): void {
  const group = typeof raw === "string" ? parsePilotGroup(raw) : null;
  if (!group) return;
  try {
    window.localStorage.setItem(PILOT_GROUP_KEY, group);
  } catch {
    /* storage blocked: the phone shows the default version */
  }
}

export function readPilotGroup(): PilotGroup | null {
  try {
    return parsePilotGroup(window.localStorage.getItem(PILOT_GROUP_KEY));
  } catch {
    return null;
  }
}

export function showsNewWrap(group: PilotGroup | null): boolean {
  return group !== "A";
}
