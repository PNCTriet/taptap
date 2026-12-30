import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { GUEST_COOKIE, isValidGuestToken } from "@/server/guest/token";
import { getSession } from "@/server/auth/session";
import { findPlayerByHash, type PilotPlayerRecord } from "@/server/offday/pilot-store";

export function hashGuestToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function readGuestToken(): Promise<string | null> {
  const value = (await cookies()).get(GUEST_COOKIE)?.value;
  return isValidGuestToken(value) ? value : null;
}

export type OffdayWriter =
  | { kind: "user"; userId: string; name: string; email: string | null; player: PilotPlayerRecord | null }
  | { kind: "pilot"; userId: string; name: string; email: null; player: PilotPlayerRecord };

/** Signed-in Google users keep their account id. Pilot guests write under `pilot-P0x`. */
export async function resolveOffdayWriter(): Promise<OffdayWriter | null> {
  const { user } = await getSession();
  const token = await readGuestToken();
  const player = token ? await findPlayerByHash(hashGuestToken(token)).catch(() => null) : null;
  if (user) {
    const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string };
    return {
      kind: "user",
      userId: user.id,
      name: String(meta.full_name || meta.name || user.email?.split("@")[0] || "").slice(0, 80),
      email: user.email ?? null,
      player,
    };
  }
  if (player) {
    return { kind: "pilot", userId: `pilot-${player.code}`, name: player.code, email: null, player };
  }
  return null;
}
