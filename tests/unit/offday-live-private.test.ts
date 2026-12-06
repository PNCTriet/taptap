import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

describe("offday live channel is private", () => {
  it("client joins offday-live as a private channel with the user's JWT", () => {
    const src = readFileSync(join(root, "src/components/offday/use-live.ts"), "utf8");
    expect(src).toMatch(/private:\s*true/);
    expect(src).toMatch(/realtime\.setAuth\(/);
    expect(src).toMatch(/auth\.getSession\(\)/);
  });

  it("migration only lets signed-in, non-anonymous users read or send on offday-live", () => {
    const sql = readFileSync(join(root, "supabase/migrations/20261206120000_offday_live_realtime_rls.sql"), "utf8");
    expect(sql).toMatch(/on realtime\.messages\s+for select\s+to authenticated/);
    expect(sql).toMatch(/on realtime\.messages\s+for insert\s+to authenticated/);
    expect(sql).toMatch(/realtime\.topic\(\)\) = 'offday-live'/);
    expect(sql).toMatch(/is_anonymous/);
    expect(sql).not.toMatch(/to anon/);
  });
});
