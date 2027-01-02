"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { isSupabasePublicEnvConfigured } from "@/lib/env";
import { createClientSupabaseClient } from "@/lib/supabase/client";

/**
 * Live positions of everyone on the Off Day map, over Supabase Realtime Presence on the PRIVATE
 * channel "offday-live". Realtime Authorization (RLS on realtime.messages, migration
 * 20261206120000_offday_live_realtime_rls.sql) lets only signed-in users listen or send, so the
 * hook joins only with a Supabase session. Nothing is stored: a dot disappears when that phone leaves.
 */
export const LIVE_CHANNEL = "offday-live";
const DEVICE_KEY = "taptap_op2_offday_device_v1";
/** Dots older than this are hidden (the phone stopped sending). */
export const LIVE_STALE_MS = 2 * 60_000;
const SEND_EVERY_MS = 3000;

export type LivePeer = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  acc: number;
  t: number;
};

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
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const idRef = useRef<string>("");
  const lastSent = useRef(0);
  const latest = useRef(me);
  latest.current = me;

  useEffect(() => {
    if (!enabled || !isSupabasePublicEnvConfigured()) return;
    idRef.current = deviceId();
    const supabase = createClientSupabaseClient();
    let channel: RealtimeChannel | null = null;
    let cancelled = false;
    let tidy = 0;
    let joining = false;

    const join = async () => {
      if (joining || channel) return;
      joining = true;
      try {
        await joinNow();
      } finally {
        joining = false;
      }
    };

    const joinNow = async () => {
      // Private channel: needs a signed-in session; without one, do not try (the server would refuse).
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (!data.session) {
        setSignedIn(false);
        return;
      }
      setSignedIn(true);
      await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase.channel(LIVE_CHANNEL, {
        config: { private: true, presence: { key: idRef.current } },
      });
      channelRef.current = channel;
      start(channel);
    };

    const start = (channel: RealtimeChannel) => {
      const read = () => {
        const state = channel.presenceState<LivePeer>();
        const now = Date.now();
        const list: LivePeer[] = [];
        for (const [key, metas] of Object.entries(state)) {
          if (key === idRef.current) continue;
          const last = metas[metas.length - 1];
          if (!last || !Number.isFinite(last.lat) || !Number.isFinite(last.lng)) continue;
          if (now - last.t > LIVE_STALE_MS) continue;
          list.push({
            id: key,
            name: String(last.name ?? ""),
            lat: last.lat,
            lng: last.lng,
            acc: Number(last.acc) || 0,
            t: last.t,
          });
        }
        setPeers(list);
      };

      const send = async () => {
        const fix = latest.current;
        if (!fix || channelRef.current !== channel) return;
        lastSent.current = Date.now();
        await channel
          .track({
            name: fix.name,
            lat: fix.lat,
            lng: fix.lng,
            acc: fix.acc ?? 0,
            t: Date.now(),
          })
          .catch(() => undefined);
      };

      channel.on("presence", { event: "sync" }, read).subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED" && latest.current) {
          lastSent.current = 0;
          void send();
        }
      });
      // Re-read so stale dots drop off even when nobody moves.
      tidy = window.setInterval(read, 15_000);
    };

    void join();
    // Sign-in or token refresh: rejoin with the new JWT (RLS reads it).
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" && session) void supabase.realtime.setAuth(session.access_token);
      if ((event === "SIGNED_IN" && !channel) || event === "SIGNED_OUT") {
        if (channel) {
          void supabase.removeChannel(channel);
          channel = null;
          channelRef.current = null;
          setConnected(false);
          setPeers([]);
        }
        if (event === "SIGNED_IN") void join();
        else setSignedIn(false);
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
      window.clearInterval(tidy);
      channelRef.current = null;
      if (channel) {
        void channel.untrack().catch(() => undefined);
        void supabase.removeChannel(channel);
      }
    };
  }, [enabled]);

  // Share this phone's position, at most every few seconds.
  useEffect(() => {
    const channel = channelRef.current;
    if (!me || !channel || !connected) return;
    if (Date.now() - lastSent.current < SEND_EVERY_MS) return;
    lastSent.current = Date.now();
    void channel
      .track({
        name: me.name,
        lat: me.lat,
        lng: me.lng,
        acc: me.acc ?? 0,
        t: Date.now(),
      })
      .catch(() => undefined);
  }, [me, connected]);

  return { peers, connected, signedIn };
}
