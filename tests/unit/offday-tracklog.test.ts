import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session: { user: { id: string; email?: string; user_metadata?: Record<string, string> } | null; isPlatformAdmin: boolean; pilot: boolean } = {
  user: null,
  isPlatformAdmin: false,
  pilot: false,
};
vi.mock("@/server/auth/session", () => ({
  getSession: async () => ({ supabase: null, user: session.user, isPlatformAdmin: session.isPlatformAdmin }),
}));
const saved: Array<{ source: string; userId: string; points: unknown[] }> = [];
vi.mock("@/server/offday/track-store", () => ({
  trackStoreReady: () => true,
  writeTrackLog: async (log: { source: string; userId: string; points: unknown[] }) => {
    saved.push(log);
  },
  readTrackLogs: async () => saved,
}));
vi.mock("@/server/offday/pilot-identity", () => ({
  resolveOffdayWriter: async () =>
    session.user
      ? {
          kind: "user",
          userId: session.user.id,
          name: String(session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || ""),
          email: session.user.email ?? null,
          player: null,
        }
      : session.pilot
        ? { kind: "pilot", userId: "pilot-P01", name: "P01", email: null, player: { code: "P01" } }
        : null,
}));

import { GET, POST } from "@/app/api/offday/track/route";
import { toCsv, toGpx, type OffdayTrackLog } from "@/lib/offday/tracklog";

const points = [
  { lat: 10.788, lng: 106.704, t: 1_700_000_000_000, acc: 6 },
  { lat: 10.7882, lng: 106.7043, t: 1_700_000_010_000, acc: 8 },
];
function post(body: unknown) {
  return POST(new Request("http://x/api/offday/track", { method: "POST", body: JSON.stringify(body) }) as never);
}

describe("Off Day tracklogs", () => {
  beforeEach(() => {
    saved.length = 0;
  });

  it("needs a signed-in user to save and the admin to read", async () => {
    session.user = null;
    session.pilot = false;
    session.isPlatformAdmin = false;
    expect((await post({ startedAt: 1, finishedAt: null, points })).status).toBe(401);
    session.user = { id: "visitor-1", email: "a@b.c" };
    expect((await GET()).status).toBe(403);
    expect(saved).toHaveLength(0);
  });

  it("saves a visitor's walk under their own id, never as an admin log", async () => {
    session.user = { id: "visitor-1", email: "a@b.c", user_metadata: { full_name: "An" } };
    session.pilot = false;
    session.isPlatformAdmin = false;
    const res = await post({ startedAt: 1_700_000_000_000, finishedAt: null, points, source: "admin", userId: "someone-else" });
    expect(res.status).toBe(200);
    expect(saved[0]).toMatchObject({ userId: "visitor-1", source: "visitor" });
    session.isPlatformAdmin = true;
    expect((await GET()).status).toBe(200);
  });

  it("exports GPX with anchors as waypoints, and CSV", () => {
    const log: OffdayTrackLog = {
      userId: "u",
      name: "Đức <admin>",
      email: null,
      source: "admin",
      startedAt: points[0]!.t,
      finishedAt: null,
      updatedAt: "",
      points,
    };
    const gpx = toGpx([log], [{ name: "Mốc 1", lat: 10.7881, lng: 106.7041 }]);
    expect(gpx).toContain('<wpt lat="10.7881000" lon="106.7041000"><name>Mốc 1</name></wpt>');
    expect(gpx).toContain("&lt;admin&gt;");
    expect(gpx.match(/<trkpt /g)).toHaveLength(2);
    expect(toCsv([log]).trim().split("\n")).toHaveLength(3);
  });

  it("lets a Pilot 01 guest cookie save a track without Google sign-in", async () => {
    session.user = null;
    session.pilot = true;
    session.isPlatformAdmin = false;
    const res = await post({ startedAt: 1_700_000_000_000, finishedAt: null, points });
    expect(res.status).toBe(200);
    expect(saved[0]).toMatchObject({ userId: "pilot-P01", source: "visitor" });
  });
});
