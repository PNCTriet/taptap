import { afterEach, describe, expect, it, vi } from "vitest";

describe("Off Day mandatory login flag", () => {
  const previous = process.env.NEXT_PUBLIC_OFFDAY_REQUIRE_LOGIN;

  afterEach(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_OFFDAY_REQUIRE_LOGIN;
    else process.env.NEXT_PUBLIC_OFFDAY_REQUIRE_LOGIN = previous;
    vi.resetModules();
  });

  it("defaults to bypassing mandatory login when the env flag is unset", async () => {
    delete process.env.NEXT_PUBLIC_OFFDAY_REQUIRE_LOGIN;
    vi.resetModules();
    const mod = await import("@/lib/offday/auth-access");
    expect(mod.OFFDAY_REQUIRE_MANDATORY_LOGIN).toBe(false);
    expect(mod.OFFDAY_BYPASS_MANDATORY_LOGIN).toBe(true);
  });

  it("requires login only when NEXT_PUBLIC_OFFDAY_REQUIRE_LOGIN=1", async () => {
    process.env.NEXT_PUBLIC_OFFDAY_REQUIRE_LOGIN = "1";
    vi.resetModules();
    const mod = await import("@/lib/offday/auth-access");
    expect(mod.OFFDAY_REQUIRE_MANDATORY_LOGIN).toBe(true);
    expect(mod.OFFDAY_BYPASS_MANDATORY_LOGIN).toBe(false);
  });
});