"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { isSupabasePublicEnvConfigured } from "@/lib/env";
import { createClientSupabaseClient } from "@/lib/supabase/client";

/**
 * Live positions of everyone on the Off Day map, over Supabase Realtime Presence
 * (channel "offday-live"). Nothing is stored: a dot disappears when that phone leaves.
 */
export const LIVE_CHANNEL = "offday-live";
const DEVICE_KEY = "taptap_offday_device_v1";
/** Dots older than this are hidden (the phone stopped sending). */
export const LIVE_STALE_MS = 2 * 60_000;
const SEND_EVERY_MS = 3000;

export type LivePeer = { id: string; name: string; lat: number; lng: number; acc: number; t: number };

function deviceId(): string {
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/**
 * Joins the live channel. With `me` set (a fix and a name) this phone shares its position;
 * without it (the admin page) it only watches. Returns the other phones.
 */
export function useLivePeers(me: { name: string; lat: number; lng: number; acc?: number } | null, enabled = true) {
  const [peers, setPeers] = useState<LivePeer[]>([]);
  const [connected, setConnected] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const idRef = useRef<string>("");
  const lastSent = useRef(0);
  const latest = useRef(me);
  latest.current = me;

  useEffect(() => {
    if (!enabled || !isSupabasePublicEnvConfigured()) return;
    idRef.current = deviceId();
    const supabase = createClientSupabaseClient();
    const channel = supabase.channel(LIVE_CHANNEL, { config: { presence: { key: idRef.current } } });
    channelRef.current = channel;

    const read = () => {
      const state = channel.presenceState<LivePeer>();
      const now = Date.now();
      const list: LivePeer[] = [];
      for (const [key, metas] of Object.entries(state)) {
        if (key === idRef.current) continue;
        const last = metas[metas.length - 1];
        if (!last || !Number.isFinite(last.lat) || !Number.isFinite(last.lng)) continue;
        if (now - last.t > LIVE_STALE_MS) continue;
        list.push({ id: key, name: String(last.name ?? ""), lat: last.lat, lng: last.lng, acc: Number(last.acc) || 0, t: last.t });
      }
      setPeers(list);
    };

    channel
      .on("presence", { event: "sync" }, read)
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED" && latest.current) {
          lastSent.current = 0;
          void send();
        }
      });

    async function send() {
      const fix = latest.current;
      if (!fix || channelRef.current !== channel) return;
      lastSent.current = Date.now();
      await channel.track({ name: fix.name, lat: fix.lat, lng: fix.lng, acc: fix.acc ?? 0, t: Date.now() }).catch(() => undefined);
    }
    // Re-read so stale dots drop off even when nobody moves.
    const tidy = window.setInterval(read, 15_000);

    return () => {
      window.clearInterval(tidy);
      channelRef.current = null;
      void channel.untrack().catch(() => undefined);
      void supabase.removeChannel(channel);
    };
  }, [enabled]);

  // Share this phone's position, at most every few seconds.
  useEffect(() => {
    const channel = channelRef.current;
    if (!me || !channel || !connected) return;
    if (Date.now() - lastSent.current < SEND_EVERY_MS) return;
    lastSent.current = Date.now();
    void channel.track({ name: me.name, lat: me.lat, lng: me.lng, acc: me.acc ?? 0, t: Date.now() }).catch(() => undefined);
  }, [me, connected]);

  return { peers, connected };
}
