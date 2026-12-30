import { describe, expect, it } from "vitest";
import {
  compareGroups,
  dedupeEvents,
  parseEntrySrc,
  parsePilotCode,
  parsePilotGroup,
  playerLink,
  playersCsv,
  samplePilotData,
  stationLink,
  summarizeUserAgent,
  type PilotPlayerRow,
  type PilotStoredEvent,
} from "@/lib/offday/pilot";
import { ackEvents, backoffMs, enqueueEvent, flushQueue, readQueue, PILOT_QUEUE_KEY } from "@/lib/offday/pilot-queue";

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    data,
  };
}

describe("Pilot 01 identity parsing", () => {
  it("accepts lowercase player codes and groups", () => {
    expect(parsePilotCode("p01")).toBe("P01");
    expect(parsePilotCode("P10")).toBe("P10");
    expect(parsePilotCode("P11")).toBeNull();
    expect(parsePilotGroup("a")).toBe("A");
    expect(parsePilotGroup("B")).toBe("B");
    expect(parsePilotGroup("C")).toBeNull();
  });

  it("documents NFC vs QR station links", () => {
    expect(playerLink("P01", "A")).toBe("/?p=P01&g=A");
    expect(stationLink("voi", "nfc")).toBe("/?tag=voi&src=nfc");
    expect(stationLink("voi", "qr")).toBe("/?tag=voi&src=qr");
    expect(parseEntrySrc("NFC")).toBe("nfc");
    expect(parseEntrySrc("qr")).toBe("qr");
    expect(parseEntrySrc(null)).toBe("unknown");
  });

  it("summarises the device without personal data", () => {
    expect(summarizeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).toBe("iPhone · Safari");
    expect(summarizeUserAgent("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36")).toBe("Android · Chrome");
  });
});

describe("Pilot 01 event queue and dedupe", () => {
  it("drops duplicate client ids", () => {
    expect(dedupeEvents([{ id: "a" }, { id: "b" }, { id: "a" }]).map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("persists events and keeps them after a failed flush", async () => {
    const store = memoryStore();
    enqueueEvent({ id: "evt-0001", type: "app_enter", t: 1 }, store);
    enqueueEvent({ id: "evt-0001", type: "app_enter", t: 1 }, store);
    expect(readQueue(store)).toHaveLength(1);
    const failed = await flushQueue(async () => false, store);
    expect(failed.ok).toBe(false);
    expect(readQueue(store)).toHaveLength(1);
    expect(readQueue(store)[0]?.attempts).toBe(1);
    const ok = await flushQueue(async () => true, store);
    expect(ok).toEqual({ sent: 1, remaining: 0, ok: true });
    expect(store.getItem(PILOT_QUEUE_KEY)).toBe("[]");
  });

  it("acks only the ids the server accepted", () => {
    const store = memoryStore();
    enqueueEvent({ id: "evt-0001", type: "map_open", t: 1 }, store);
    enqueueEvent({ id: "evt-0002", type: "wrap_open", t: 2 }, store);
    ackEvents(["evt-0001"], store);
    expect(readQueue(store).map((e) => e.id)).toEqual(["evt-0002"]);
  });

  it("backs off up to 30 seconds", () => {
    expect(backoffMs(0)).toBe(1000);
    expect(backoffMs(3)).toBe(8000);
    expect(backoffMs(10)).toBe(30_000);
  });
});

describe("Pilot 01 A/B aggregation", () => {
  const players: PilotPlayerRow[] = [
    { code: "P01", group: "A", device: "iPhone · Safari", enteredAt: "2027-01-03T02:00:00.000Z", lastSeenAt: "2027-01-03T03:00:00.000Z" },
    { code: "P02", group: "A", device: "Android · Chrome", enteredAt: "2027-01-03T02:00:00.000Z", lastSeenAt: "2027-01-03T03:00:00.000Z" },
    { code: "P06", group: "B", device: "Android · Chrome", enteredAt: "2027-01-03T02:00:00.000Z", lastSeenAt: "2027-01-03T03:00:00.000Z" },
  ];
  const events: PilotStoredEvent[] = [
    { id: "1", playerCode: "P01", group: "A", type: "app_enter", stationId: null, src: "link", step: "app", payload: {}, clientTs: "2027-01-03T02:00:00.000Z", createdAt: "2027-01-03T02:00:00.000Z", device: "iPhone · Safari" },
    { id: "2", playerCode: "P01", group: "A", type: "station_enter", stationId: "huou", src: "nfc", step: "station", payload: {}, clientTs: "2027-01-03T02:01:00.000Z", createdAt: "2027-01-03T02:01:00.000Z", device: "iPhone · Safari" },
    { id: "3", playerCode: "P01", group: "A", type: "station_complete", stationId: "huou", src: null, step: "result", payload: { durationSec: 80 }, clientTs: "2027-01-03T02:03:00.000Z", createdAt: "2027-01-03T02:03:00.000Z", device: "iPhone · Safari" },
    { id: "4", playerCode: "P01", group: "A", type: "station_enter", stationId: "voi", src: "nfc", step: "station", payload: {}, clientTs: "2027-01-03T02:10:00.000Z", createdAt: "2027-01-03T02:10:00.000Z", device: "iPhone · Safari" },
    { id: "5", playerCode: "P01", group: "A", type: "station_complete", stationId: "voi", src: null, step: "result", payload: { durationSec: 100 }, clientTs: "2027-01-03T02:12:00.000Z", createdAt: "2027-01-03T02:12:00.000Z", device: "iPhone · Safari" },
    { id: "6", playerCode: "P01", group: "A", type: "station_complete", stationId: "huou", src: null, step: "result", payload: { durationSec: 20 }, clientTs: "2027-01-03T02:13:00.000Z", createdAt: "2027-01-03T02:13:00.000Z", device: "iPhone · Safari" },
    { id: "7", playerCode: "P01", group: "A", type: "station_enter", stationId: "ngua", src: "qr", step: "station", payload: {}, clientTs: "2027-01-03T02:20:00.000Z", createdAt: "2027-01-03T02:20:00.000Z", device: "iPhone · Safari" },
    { id: "8", playerCode: "P01", group: "A", type: "station_complete", stationId: "ngua", src: null, step: "result", payload: { durationSec: 90 }, clientTs: "2027-01-03T02:22:00.000Z", createdAt: "2027-01-03T02:22:00.000Z", device: "iPhone · Safari" },
    { id: "9", playerCode: "P01", group: "A", type: "wrap_download", stationId: null, src: null, step: "wrap", payload: { ok: true }, clientTs: "2027-01-03T02:30:00.000Z", createdAt: "2027-01-03T02:30:00.000Z", device: "iPhone · Safari" },
    { id: "10", playerCode: "P06", group: "B", type: "app_enter", stationId: null, src: "link", step: "app", payload: {}, clientTs: "2027-01-03T02:00:00.000Z", createdAt: "2027-01-03T02:00:00.000Z", device: "Android · Chrome" },
    { id: "11", playerCode: "P06", group: "B", type: "station_enter", stationId: "huou", src: "qr", step: "station", payload: {}, clientTs: "2027-01-03T02:05:00.000Z", createdAt: "2027-01-03T02:05:00.000Z", device: "Android · Chrome" },
    { id: "12", playerCode: "P06", group: "B", type: "station_complete", stationId: "huou", src: null, step: "result", payload: { durationSec: 150 }, clientTs: "2027-01-03T02:08:00.000Z", createdAt: "2027-01-03T02:08:00.000Z", device: "Android · Chrome" },
  ];

  it("counts distinct stations, continuation, route, wrap, and QR share as n out of 5", () => {
    const compare = compareGroups(players, events);
    expect(compare.A.n).toBe(5);
    expect(compare.A.entered).toBe(2);
    expect(compare.A.station1).toBe(1);
    expect(compare.A.station2).toBe(1);
    expect(compare.A.fullRoute).toBe(1);
    expect(compare.A.wrapDownloaded).toBe(1);
    expect(compare.A.qrEntries).toBe(1);
    expect(compare.A.stationEntries).toBe(3);
    expect(compare.A.avgStationSec).toBe(72.5);
    expect(compare.B.entered).toBe(1);
    expect(compare.B.station1).toBe(1);
    expect(compare.B.station2).toBe(0);
    expect(compare.B.fullRoute).toBe(0);
    expect(compare.B.qrShare).toBe(1);
  });

  it("exports one CSV row per P01–P10 with no email or phone", () => {
    const csv = playersCsv(players, events);
    expect(csv).toContain("code,group,device");
    expect(csv).not.toMatch(/\bemail\b|\bphone\b|@/i);
    expect(csv.trim().split("\n")).toHaveLength(11);
    expect(csv).toContain("P01,A,iPhone · Safari,true,true,true,true,3");
    expect(csv).toContain("P10,");
  });

  it("keeps sample data labelled by using fake ids", () => {
    const sample = samplePilotData();
    expect(sample.players).toHaveLength(10);
    expect(sample.events.every((event) => event.id.startsWith("sample-"))).toBe(true);
    expect(compareGroups(sample.players, sample.events).A.entered).toBeGreaterThan(0);
  });
});
