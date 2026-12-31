/**
 * Off Day Pilot 01 measurement contract.
 *
 * Player links (open once on the assigned phone):
 *   /?p=P01&g=A     group A
 *   /?p=P06&g=B     group B
 *   Codes and groups are case-insensitive (`p=p01&g=a` works).
 *
 * Station links written to NFC tags and QR codes:
 *   NFC:  /?tag=<animalId>&src=nfc     e.g. /?tag=voi&src=nfc
 *   QR:   /?tag=<animalId>&src=qr      e.g. /?tag=voi&src=qr
 *   After the guest cookie is set, later NFC/QR visits do not need `p` or `g`.
 *   A station URL with `tag` and no `src` is logged as entry_src=unknown.
 *
 * Short route: 3–5 stations. Completing the route = 3 distinct stations
 * (re-scanning the same station does not count again).
 */

export const PILOT_CODES = ["P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10"] as const;
export type PilotCode = (typeof PILOT_CODES)[number];
export type PilotGroup = "A" | "B";
export type PilotEntrySrc = "nfc" | "qr" | "unknown" | "link";

export const PILOT_ROUTE_MIN = 3;
export const PILOT_GROUP_SIZE = 5;

export const PILOT_EVENT_TYPES = [
  "app_enter",
  "station_enter",
  "station_complete",
  "station_leave",
  "login_shown",
  "login_ok",
  "login_stall",
  "camera_ok",
  "camera_fail",
  "filter_chosen",
  "retake",
  "photo_save",
  "map_open",
  "nfc_photo_open",
  "milestone",
  "wrap_open",
  "wrap_download",
  "client_error",
] as const;
export type PilotEventType = (typeof PILOT_EVENT_TYPES)[number];

export type PilotEventInput = {
  id: string;
  type: PilotEventType;
  t: number;
  stationId?: string;
  src?: PilotEntrySrc;
  step?: string;
  payload?: Record<string, unknown>;
};

export type PilotPlayerRow = {
  code: PilotCode;
  group: PilotGroup | null;
  device: string | null;
  enteredAt: string | null;
  lastSeenAt: string | null;
};

export type PilotStoredEvent = {
  id: string;
  playerCode: PilotCode;
  group: PilotGroup | null;
  type: string;
  stationId: string | null;
  src: PilotEntrySrc | null;
  step: string | null;
  payload: Record<string, unknown>;
  clientTs: string | null;
  createdAt: string;
  device: string | null;
};

export type PilotLiveRow = {
  code: PilotCode;
  group: PilotGroup | null;
  entered: boolean;
  currentStation: string | null;
  stationsCompleted: number;
  timeAtStationSec: number | null;
  lastSeenAt: string | null;
  device: string | null;
  recentErrors: { at: string; step: string | null; message: string }[];
};

export type PilotGroupStats = {
  group: PilotGroup;
  n: number;
  entered: number;
  station1: number;
  station2: number;
  fullRoute: number;
  wrapDownloaded: number;
  stationEntries: number;
  qrEntries: number;
  qrShare: number | null;
  avgStationSec: number | null;
};

const CODE_SET = new Set<string>(PILOT_CODES);
const TYPE_SET = new Set<string>(PILOT_EVENT_TYPES);

export function parsePilotCode(raw: string | null | undefined): PilotCode | null {
  const code = raw?.trim().toUpperCase() ?? "";
  return CODE_SET.has(code) ? (code as PilotCode) : null;
}

export function parsePilotGroup(raw: string | null | undefined): PilotGroup | null {
  const group = raw?.trim().toUpperCase() ?? "";
  return group === "A" || group === "B" ? group : null;
}

export function parseEntrySrc(raw: string | null | undefined): PilotEntrySrc {
  const src = raw?.trim().toLowerCase() ?? "";
  if (src === "nfc" || src === "qr" || src === "link") return src;
  return "unknown";
}

export function isPilotEventType(value: string): value is PilotEventType {
  return TYPE_SET.has(value);
}

export function summarizeUserAgent(ua: string | null | undefined): string {
  const text = ua ?? "";
  const os = /iPhone|iPad|iPod/i.test(text) ? "iPhone" : /Android/i.test(text) ? "Android" : "Other";
  const browser = /CriOS|Chrome/i.test(text) && !/Edg/i.test(text)
    ? "Chrome"
    : /FxiOS|Firefox/i.test(text)
      ? "Firefox"
      : /Edg/i.test(text)
        ? "Edge"
        : /Safari/i.test(text)
          ? "Safari"
          : "Browser";
  return `${os} · ${browser}`;
}

export function playerLink(code: PilotCode, group: PilotGroup, origin = ""): string {
  return `${origin}/?p=${code}&g=${group}`;
}

export function stationLink(animalId: string, src: "nfc" | "qr", origin = ""): string {
  return `${origin}/?tag=${encodeURIComponent(animalId)}&src=${src}`;
}

/** Drop duplicate client ids, keeping the first occurrence. */
export function dedupeEvents<T extends { id: string }>(events: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const event of events) {
    if (!event.id || seen.has(event.id)) continue;
    seen.add(event.id);
    out.push(event);
  }
  return out;
}

function eventTime(event: PilotStoredEvent): number {
  const client = event.clientTs ? Date.parse(event.clientTs) : NaN;
  if (Number.isFinite(client)) return client;
  const created = Date.parse(event.createdAt);
  return Number.isFinite(created) ? created : 0;
}

function payloadString(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];
  return typeof value === "string" && value ? value : null;
}

function payloadNumber(payload: Record<string, unknown>, key: string): number | null {
  const value = payload[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function emptyRoster(): PilotPlayerRow[] {
  return PILOT_CODES.map((code) => ({
    code,
    group: null,
    device: null,
    enteredAt: null,
    lastSeenAt: null,
  }));
}

export function buildLiveRows(
  players: readonly PilotPlayerRow[],
  events: readonly PilotStoredEvent[],
  now = Date.now()
): PilotLiveRow[] {
  const byPlayer = new Map<string, PilotStoredEvent[]>();
  for (const event of events) {
    const list = byPlayer.get(event.playerCode) ?? [];
    list.push(event);
    byPlayer.set(event.playerCode, list);
  }
  const roster = players.length ? players : emptyRoster();
  return PILOT_CODES.map((code) => {
    const player = roster.find((row) => row.code === code) ?? {
      code,
      group: null,
      device: null,
      enteredAt: null,
      lastSeenAt: null,
    };
    const list = [...(byPlayer.get(code) ?? [])].sort((a, b) => eventTime(a) - eventTime(b));
    const completed = new Set<string>();
    let currentStation: string | null = null;
    let stationStarted: number | null = null;
    const recentErrors: PilotLiveRow["recentErrors"] = [];
    for (const event of list) {
      if (event.type === "station_enter" && event.stationId) {
        currentStation = event.stationId;
        stationStarted = eventTime(event);
      }
      if (event.type === "station_complete" && event.stationId) {
        completed.add(event.stationId);
        currentStation = event.stationId;
        stationStarted = null;
      }
      if (event.type === "station_leave") {
        stationStarted = null;
      }
      if (event.type === "client_error") {
        recentErrors.push({
          at: event.clientTs ?? event.createdAt,
          step: event.step,
          message: payloadString(event.payload, "message") ?? "error",
        });
      }
    }
    const last = list[list.length - 1];
    const lastSeenAt = player.lastSeenAt ?? last?.clientTs ?? last?.createdAt ?? player.enteredAt;
    return {
      code,
      group: player.group,
      entered: Boolean(player.enteredAt || list.length),
      currentStation,
      stationsCompleted: completed.size,
      timeAtStationSec: stationStarted ? Math.max(0, Math.round((now - stationStarted) / 1000)) : null,
      lastSeenAt,
      device: player.device,
      recentErrors: recentErrors.slice(-3).reverse(),
    };
  });
}

function completedStations(events: readonly PilotStoredEvent[]): string[] {
  const order: string[] = [];
  for (const event of [...events].sort((a, b) => eventTime(a) - eventTime(b))) {
    if (event.type === "station_complete" && event.stationId && !order.includes(event.stationId)) {
      order.push(event.stationId);
    }
  }
  return order;
}

function enteredStations(events: readonly PilotStoredEvent[]): string[] {
  const order: string[] = [];
  for (const event of [...events].sort((a, b) => eventTime(a) - eventTime(b))) {
    if ((event.type === "station_enter" || event.type === "station_complete") && event.stationId && !order.includes(event.stationId)) {
      order.push(event.stationId);
    }
  }
  return order;
}

function stationDurations(events: readonly PilotStoredEvent[]): number[] {
  const starts = new Map<string, number>();
  const durations: number[] = [];
  for (const event of [...events].sort((a, b) => eventTime(a) - eventTime(b))) {
    if (event.type === "station_enter" && event.stationId) starts.set(event.stationId, eventTime(event));
    if (event.type === "station_complete" && event.stationId) {
      const fromPayload = payloadNumber(event.payload, "durationSec");
      if (fromPayload != null) durations.push(fromPayload);
      else {
        const started = starts.get(event.stationId);
        if (started) durations.push(Math.max(0, (eventTime(event) - started) / 1000));
      }
    }
  }
  return durations;
}

export function playerMetrics(player: PilotPlayerRow, events: readonly PilotStoredEvent[]) {
  const mine = events.filter((event) => event.playerCode === player.code);
  const completed = completedStations(mine);
  const entered = enteredStations(mine);
  const stationEntries = mine.filter((event) => event.type === "station_enter" && (event.src === "nfc" || event.src === "qr"));
  const qrEntries = stationEntries.filter((event) => event.src === "qr").length;
  const durations = stationDurations(mine);
  const wrapDownloaded = mine.some((event) => event.type === "wrap_download" && event.payload.ok !== false);
  const photoSaves = mine.filter((event) => event.type === "photo_save");
  return {
    code: player.code,
    group: player.group,
    device: player.device,
    entered: Boolean(player.enteredAt || mine.some((event) => event.type === "app_enter") || mine.length > 0),
    station1: completed.length >= 1,
    continuedToStation2: entered.length >= 2 || completed.length >= 2,
    fullRoute: completed.length >= PILOT_ROUTE_MIN,
    stationsCompleted: completed.length,
    wrapOpened: mine.some((event) => event.type === "wrap_open"),
    wrapDownloaded,
    photoSaveTapped: photoSaves.length > 0,
    photoSaveOk: photoSaves.some((event) => event.payload.ok === true),
    stationEntries: stationEntries.length,
    qrEntries,
    nfcEntries: stationEntries.filter((event) => event.src === "nfc").length,
    avgStationSec: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
    errors: mine.filter((event) => event.type === "client_error").length,
    lastSeenAt: player.lastSeenAt,
  };
}

export function compareGroups(
  players: readonly PilotPlayerRow[],
  events: readonly PilotStoredEvent[]
): { A: PilotGroupStats; B: PilotGroupStats } {
  const metrics = (players.length ? players : emptyRoster()).map((player) => playerMetrics(player, events));
  const of = (group: PilotGroup): PilotGroupStats => {
    const rows = metrics.filter((row) => row.group === group);
    const n = PILOT_GROUP_SIZE;
    const stationEntries = rows.reduce((sum, row) => sum + row.stationEntries, 0);
    const qrEntries = rows.reduce((sum, row) => sum + row.qrEntries, 0);
    const avgs = rows.map((row) => row.avgStationSec).filter((value): value is number => value != null);
    return {
      group,
      n,
      entered: rows.filter((row) => row.entered).length,
      station1: rows.filter((row) => row.station1).length,
      station2: rows.filter((row) => row.continuedToStation2).length,
      fullRoute: rows.filter((row) => row.fullRoute).length,
      wrapDownloaded: rows.filter((row) => row.wrapDownloaded).length,
      stationEntries,
      qrEntries,
      qrShare: stationEntries ? qrEntries / stationEntries : null,
      avgStationSec: avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : null,
    };
  };
  return { A: of("A"), B: of("B") };
}

function csvCell(value: string | number | boolean | null | undefined): string {
  if (value == null) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function playersCsv(players: readonly PilotPlayerRow[], events: readonly PilotStoredEvent[]): string {
  const header = [
    "code",
    "group",
    "device",
    "entered",
    "station_1",
    "continued_station_2",
    "full_route",
    "stations_completed",
    "wrap_opened",
    "wrap_downloaded",
    "station_entries",
    "nfc_entries",
    "qr_entries",
    "avg_station_sec",
    "errors",
    "last_seen_at",
  ];
  const roster = players.length ? players : emptyRoster();
  const lines = [header.join(",")];
  for (const code of PILOT_CODES) {
    const player = roster.find((row) => row.code === code) ?? { code, group: null, device: null, enteredAt: null, lastSeenAt: null };
    const m = playerMetrics(player, events);
    lines.push(
      [
        m.code,
        m.group,
        m.device,
        m.entered,
        m.station1,
        m.continuedToStation2,
        m.fullRoute,
        m.stationsCompleted,
        m.wrapOpened,
        m.wrapDownloaded,
        m.stationEntries,
        m.nfcEntries,
        m.qrEntries,
        m.avgStationSec == null ? "" : Math.round(m.avgStationSec),
        m.errors,
        m.lastSeenAt,
      ]
        .map(csvCell)
        .join(",")
    );
  }
  return lines.join("\n") + "\n";
}

export function eventsCsv(events: readonly PilotStoredEvent[]): string {
  const header = ["client_event_id", "player_code", "group", "type", "station_id", "src", "step", "client_ts", "created_at", "device", "payload"];
  const lines = [header.join(",")];
  for (const event of events) {
    lines.push(
      [
        event.id,
        event.playerCode,
        event.group,
        event.type,
        event.stationId,
        event.src,
        event.step,
        event.clientTs,
        event.createdAt,
        event.device,
        JSON.stringify(event.payload ?? {}),
      ]
        .map(csvCell)
        .join(",")
    );
  }
  return lines.join("\n") + "\n";
}

/** Clearly fake sample used only for admin screenshots / `?sample=1`. */
export function samplePilotData(now = Date.parse("2027-01-03T03:10:00.000Z")): {
  players: PilotPlayerRow[];
  events: PilotStoredEvent[];
} {
  const groups: Record<PilotCode, PilotGroup> = {
    P01: "A",
    P02: "A",
    P03: "A",
    P04: "A",
    P05: "A",
    P06: "B",
    P07: "B",
    P08: "B",
    P09: "B",
    P10: "B",
  };
  const devices: Record<PilotCode, string> = {
    P01: "iPhone · Safari",
    P02: "Android · Chrome",
    P03: "iPhone · Safari",
    P04: "Android · Chrome",
    P05: "iPhone · Safari",
    P06: "Android · Chrome",
    P07: "iPhone · Safari",
    P08: "Android · Chrome",
    P09: "iPhone · Safari",
    P10: "Android · Chrome",
  };
  const players: PilotPlayerRow[] = PILOT_CODES.map((code, index) => ({
    code,
    group: groups[code],
    device: devices[code],
    enteredAt: new Date(now - (40 - index) * 60_000).toISOString(),
    lastSeenAt: new Date(now - index * 20_000).toISOString(),
  }));
  const events: PilotStoredEvent[] = [];
  const push = (
    code: PilotCode,
    type: string,
    offsetSec: number,
    extra: Partial<PilotStoredEvent> = {}
  ) => {
    events.push({
      id: `sample-${code}-${type}-${offsetSec}-${extra.stationId ?? "x"}`,
      playerCode: code,
      group: groups[code],
      type,
      stationId: extra.stationId ?? null,
      src: extra.src ?? null,
      step: extra.step ?? null,
      payload: extra.payload ?? {},
      clientTs: new Date(now - offsetSec * 1000).toISOString(),
      createdAt: new Date(now - offsetSec * 1000).toISOString(),
      device: devices[code],
    });
  };

  // Group A: stronger completion. Group B: more QR fallback and one crash.
  const route = ["huou", "voi", "ngua", "tegiac"];
  for (const code of ["P01", "P02", "P03", "P04"] as PilotCode[]) {
    push(code, "app_enter", 2400);
    route.slice(0, code === "P04" ? 2 : 3).forEach((station, i) => {
      push(code, "station_enter", 2200 - i * 400, { stationId: station, src: "nfc" });
      push(code, "camera_ok", 2180 - i * 400, { stationId: station });
      push(code, "filter_chosen", 2160 - i * 400, { stationId: station, payload: { filterId: "frame" } });
      push(code, "station_complete", 2000 - i * 400, { stationId: station, payload: { durationSec: 90 + i * 10 } });
    });
    if (code !== "P04") {
      push(code, "wrap_open", 400, { payload: { loadMs: 820 } });
      push(code, "wrap_download", 360, { payload: { ok: true } });
    }
  }
  push("P05", "app_enter", 1800);
  push("P05", "station_enter", 1700, { stationId: "huou", src: "qr" });
  push("P05", "camera_fail", 1680, { stationId: "huou" });

  push("P06", "app_enter", 2000);
  push("P06", "station_enter", 1900, { stationId: "huou", src: "nfc" });
  push("P06", "station_complete", 1750, { stationId: "huou", payload: { durationSec: 140 } });
  push("P06", "station_enter", 1600, { stationId: "voi", src: "qr" });
  push("P06", "station_complete", 1450, { stationId: "voi", payload: { durationSec: 130 } });
  push("P06", "station_enter", 200, { stationId: "ngua", src: "qr" });

  push("P07", "app_enter", 1500);
  push("P07", "station_enter", 1400, { stationId: "huou", src: "qr" });
  push("P07", "client_error", 1380, { stationId: "huou", step: "camera", payload: { message: "NotAllowedError" } });

  push("P08", "app_enter", 1200);
  push("P09", "app_enter", 900);
  push("P09", "map_open", 860);
  // P10 has not entered.

  players[9] = { ...players[9]!, enteredAt: null, lastSeenAt: null, device: null };
  return { players, events };
}
