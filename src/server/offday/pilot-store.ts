import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  emptyRoster,
  parsePilotCode,
  parsePilotGroup,
  PILOT_CODES,
  type PilotCode,
  type PilotEntrySrc,
  type PilotGroup,
  type PilotPlayerRow,
  type PilotStoredEvent,
} from "@/lib/offday/pilot";
import { offdayStoreReady } from "@/server/offday/map-store";

export type PilotPlayerRecord = PilotPlayerRow & { guestTokenHash: string | null };

type PlayerDb = {
  code: string;
  group_code: string | null;
  guest_token_hash: string | null;
  device_summary: string | null;
  user_agent: string | null;
  entered_at: string | null;
  last_seen_at: string | null;
};

type EventDb = {
  client_event_id: string;
  player_code: string;
  group_code: string | null;
  event_type: string;
  station_id: string | null;
  entry_src: string | null;
  step: string | null;
  payload: Record<string, unknown> | null;
  client_ts: string | null;
  created_at: string;
  device_summary: string | null;
};

function admin() {
  // New pilot tables are not in generated Database types yet.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createAdminSupabaseClient() as any;
}

export function pilotStoreReady(): boolean {
  return offdayStoreReady();
}

function toPlayer(row: PlayerDb): PilotPlayerRecord | null {
  const code = parsePilotCode(row.code);
  if (!code) return null;
  return {
    code,
    group: parsePilotGroup(row.group_code),
    device: row.device_summary,
    enteredAt: row.entered_at,
    lastSeenAt: row.last_seen_at,
    guestTokenHash: row.guest_token_hash,
  };
}

function toEvent(row: EventDb): PilotStoredEvent | null {
  const playerCode = parsePilotCode(row.player_code);
  if (!playerCode) return null;
  const src = row.entry_src;
  return {
    id: row.client_event_id,
    playerCode,
    group: parsePilotGroup(row.group_code),
    type: row.event_type,
    stationId: row.station_id,
    src: src === "nfc" || src === "qr" || src === "unknown" || src === "link" ? src : null,
    step: row.step,
    payload: row.payload && typeof row.payload === "object" ? row.payload : {},
    clientTs: row.client_ts,
    createdAt: row.created_at,
    device: row.device_summary,
  };
}

export async function listPlayers(): Promise<PilotPlayerRecord[]> {
  const { data, error } = await admin().from("offday_pilot_players").select("*").order("code");
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as PlayerDb[]).map(toPlayer).filter((row): row is PilotPlayerRecord => !!row);
  const byCode = new Map(rows.map((row) => [row.code, row]));
  return PILOT_CODES.map(
    (code) =>
      byCode.get(code) ?? {
        code,
        group: null,
        device: null,
        enteredAt: null,
        lastSeenAt: null,
        guestTokenHash: null,
      }
  );
}

export async function findPlayerByHash(hash: string): Promise<PilotPlayerRecord | null> {
  const { data, error } = await admin().from("offday_pilot_players").select("*").eq("guest_token_hash", hash).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toPlayer(data as PlayerDb) : null;
}

export async function findPlayerByCode(code: PilotCode): Promise<PilotPlayerRecord | null> {
  const { data, error } = await admin().from("offday_pilot_players").select("*").eq("code", code).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toPlayer(data as PlayerDb) : { code, group: null, device: null, enteredAt: null, lastSeenAt: null, guestTokenHash: null };
}

export async function bindPlayer(opts: {
  code: PilotCode;
  group: PilotGroup | null;
  hash: string;
  device: string;
  userAgent: string;
}): Promise<PilotPlayerRecord> {
  const now = new Date().toISOString();
  const db = admin();
  await db.from("offday_pilot_players").update({ guest_token_hash: null }).eq("guest_token_hash", opts.hash).neq("code", opts.code);
  const existing = await findPlayerByCode(opts.code);
  const group = opts.group ?? existing?.group ?? null;
  const { error } = await db.from("offday_pilot_players").upsert(
    {
      code: opts.code,
      group_code: group,
      guest_token_hash: opts.hash,
      device_summary: opts.device,
      user_agent: opts.userAgent.slice(0, 300),
      entered_at: existing?.enteredAt ?? now,
      last_seen_at: now,
    },
    { onConflict: "code" }
  );
  if (error) throw new Error(error.message);
  const row = await findPlayerByCode(opts.code);
  if (!row) throw new Error("BIND_FAILED");
  return row;
}

export async function touchPlayer(code: PilotCode, device: string, userAgent: string): Promise<void> {
  const { error } = await admin()
    .from("offday_pilot_players")
    .update({ last_seen_at: new Date().toISOString(), device_summary: device, user_agent: userAgent.slice(0, 300) })
    .eq("code", code);
  if (error) throw new Error(error.message);
}

export async function assignPlayer(code: PilotCode, group: PilotGroup | null): Promise<void> {
  const { error } = await admin()
    .from("offday_pilot_players")
    .upsert({ code, group_code: group }, { onConflict: "code" });
  if (error) throw new Error(error.message);
}

export async function insertEvents(
  player: PilotPlayerRecord,
  events: {
    id: string;
    type: string;
    t: number;
    stationId?: string;
    src?: PilotEntrySrc;
    step?: string;
    payload?: Record<string, unknown>;
  }[]
): Promise<{ accepted: number; duplicates: number }> {
  if (!events.length) return { accepted: 0, duplicates: 0 };
  const rows = events.map((event) => ({
    client_event_id: event.id.slice(0, 80),
    player_code: player.code,
    group_code: player.group,
    event_type: event.type.slice(0, 40),
    station_id: event.stationId?.slice(0, 40) ?? null,
    entry_src: event.src ?? null,
    step: event.step?.slice(0, 40) ?? null,
    payload: sanitizePayload(event.payload),
    client_ts: Number.isFinite(event.t) ? new Date(event.t).toISOString() : null,
    device_summary: player.device,
  }));
  const { data, error } = await admin()
    .from("offday_pilot_events")
    .upsert(rows, { onConflict: "client_event_id", ignoreDuplicates: true })
    .select("client_event_id");
  if (error) throw new Error(error.message);
  const accepted = (data ?? []).length;
  return { accepted, duplicates: rows.length - accepted };
}

function sanitizePayload(payload: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!payload) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload).slice(0, 20)) {
    if (/email|phone|name/i.test(key)) continue;
    if (typeof value === "string") out[key] = value.slice(0, 240);
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "boolean") out[key] = value;
  }
  return out;
}

export async function listEvents(): Promise<PilotStoredEvent[]> {
  const { data, error } = await admin().from("offday_pilot_events").select("*").order("created_at", { ascending: true }).limit(20_000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as EventDb[]).map(toEvent).filter((row): row is PilotStoredEvent => !!row);
}

export function rosterOrEmpty(players: PilotPlayerRow[]): PilotPlayerRow[] {
  return players.length ? players : emptyRoster();
}
