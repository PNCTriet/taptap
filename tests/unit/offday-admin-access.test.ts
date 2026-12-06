import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session = { isPlatformAdmin: false };
vi.mock("@/server/auth/session", () => ({
  getSession: async () => ({ supabase: null, user: session.isPlatformAdmin ? { id: "u" } : null, isPlatformAdmin: session.isPlatformAdmin }),
}));
const writes: unknown[] = [];
vi.mock("@/server/offday/map-store", () => ({
  offdayStoreReady: () => true,
  readSharedMap: async () => null,
  writeSharedMap: async (doc: unknown) => {
    writes.push(doc);
  },
  uploadNfcPhoto: async () => "https://example.test/p.jpg",
}));

import { createEmptyAdminMap } from "@/features/offday/admin/schema";
import { GET, PUT } from "@/app/api/offday/map/route";
import { POST } from "@/app/api/offday/photo/route";

function put(body: unknown) {
  return PUT(new Request("http://x/api/offday/map", { method: "PUT", body: JSON.stringify(body) }) as never);
}

describe("Off Day map: only the admin can calibrate", () => {
  beforeEach(() => {
    writes.length = 0;
  });

  it("refuses calibration and photos from anyone who is not platform admin", async () => {
    session.isPlatformAdmin = false;
    expect((await put(createEmptyAdminMap())).status).toBe(403);
    const form = new FormData();
    form.append("animalId", "voi");
    form.append("file", new Blob(["x"], { type: "image/jpeg" }));
    expect((await POST(new Request("http://x", { method: "POST", body: form }) as never)).status).toBe(403);
    expect(writes).toHaveLength(0);
  });

  it("lets the platform admin publish", async () => {
    session.isPlatformAdmin = true;
    expect((await put(createEmptyAdminMap())).status).toBe(200);
    expect(writes).toHaveLength(1);
  });

  it("serves the map to everyone without sign-in", async () => {
    session.isPlatformAdmin = false;
    expect((await GET()).status).toBe(200);
  });

  it("visitors read only the shared map, never a calibration kept in their browser", () => {
    const hook = readFileSync(join(process.cwd(), "src/components/offday/use-admin-map.ts"), "utf8");
    expect(hook).toContain("fetchSharedMapDocument");
    expect(hook).not.toMatch(/loadAdminMap|localStorage/);
  });
});
