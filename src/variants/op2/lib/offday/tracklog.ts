/**
 * Tracklog: a GPS track kept on the server (see `server/offday/track-store.ts`), for the admin to
 * see every walk on the map and export it (GPX / CSV) with the anchors and enclosures as waypoints.
 */
import { z } from "zod";
import type { TrackPoint } from "@/variants/op2/lib/offday/track";

export const MAX_LOG_POINTS = 20_000;

const point = z.object({
  lat: z.number().finite().gte(-90).lte(90),
  lng: z.number().finite().gte(-180).lte(180),
  t: z.number().finite().nonnegative(),
  acc: z.number().finite().nonnegative().max(100_000),
});

/** What a phone sends. Who sent it comes from the session, never from the body. */
export const trackUploadSchema = z.object({
  startedAt: z.number().int().positive(),
  finishedAt: z.number().int().positive().nullable(),
  points: z.array(point).max(MAX_LOG_POINTS),
  /** "admin" = raw field log from /admin/map (accepted from platform admins only). */
  source: z.enum(["visitor", "admin"]).default("visitor"),
});
export type TrackUpload = z.infer<typeof trackUploadSchema>;

export type OffdayTrackLog = {
  userId: string;
  name: string;
  email: string | null;
  source: "visitor" | "admin";
  startedAt: number;
  finishedAt: number | null;
  updatedAt: string;
  points: TrackPoint[];
};

export type Waypoint = { name: string; lat: number; lng: number };

function xml(text: string) {
  return text.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** GPX 1.1 with every log as a track and the anchors/enclosures as waypoints (opens in Google Earth, Strava, QGIS…). */
export function toGpx(logs: readonly OffdayTrackLog[], waypoints: readonly Waypoint[]): string {
  const wpts = waypoints
    .map((w) => `  <wpt lat="${w.lat.toFixed(7)}" lon="${w.lng.toFixed(7)}"><name>${xml(w.name)}</name></wpt>`)
    .join("\n");
  const trks = logs
    .map((log) => {
      const pts = log.points
        .map(
          (p) =>
            `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lng.toFixed(7)}"><time>${new Date(p.t).toISOString()}</time><hdop>${(p.acc / 5).toFixed(1)}</hdop></trkpt>`
        )
        .join("\n");
      const name = `${log.name || log.userId} · ${new Date(log.startedAt).toISOString()}${log.source === "admin" ? " · admin" : ""}`;
      return `  <trk><name>${xml(name)}</name><trkseg>\n${pts}\n    </trkseg></trk>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Off Day" xmlns="http://www.topografix.com/GPX/1/1">\n${wpts}\n${trks}\n</gpx>\n`;
}

/** One row per GPS fix. */
export function toCsv(logs: readonly OffdayTrackLog[]): string {
  const rows = ["name,source,started_at,time,lat,lng,accuracy_m"];
  for (const log of logs) {
    const name = `"${(log.name || log.userId).replace(/"/g, '""')}"`;
    for (const p of log.points) {
      rows.push(
        [name, log.source, new Date(log.startedAt).toISOString(), new Date(p.t).toISOString(), p.lat.toFixed(7), p.lng.toFixed(7), Math.round(p.acc)].join(",")
      );
    }
  }
  return rows.join("\n") + "\n";
}

/** Sends a track to the server. Quietly does nothing when signed out or offline. */
export async function uploadTrack(upload: TrackUpload, keepalive = false): Promise<boolean> {
  try {
    const body = JSON.stringify({ ...upload, points: upload.points.slice(-MAX_LOG_POINTS) });
    // keepalive bodies are capped at 64 KB by browsers.
    const res = await fetch("/api/offday/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: keepalive && body.length < 60_000,
    });
    return res.ok;
  } catch {
    return false;
  }
}
