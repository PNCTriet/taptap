import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { parsePilotCode, parsePilotGroup, summarizeUserAgent } from "@/lib/offday/pilot";
import { GUEST_COOKIE, guestCookieOptions, isValidGuestToken, newGuestToken } from "@/server/guest/token";
import { hashGuestToken } from "@/server/offday/pilot-identity";
import { bindPlayer, findPlayerByHash, pilotStoreReady, touchPlayer } from "@/server/offday/pilot-store";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  code: z.string().max(8).optional(),
  group: z.string().max(4).optional(),
});

/** Bind or refresh the pilot guest cookie. Sets httpOnly tt_guest when a player link is opened. */
export async function POST(request: NextRequest) {
  if (!pilotStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400 });

  const code = parsePilotCode(parsed.data.code);
  const group = parsePilotGroup(parsed.data.group);
  const ua = request.headers.get("user-agent") ?? "";
  const device = summarizeUserAgent(ua);
  const jar = await cookies();
  const existing = jar.get(GUEST_COOKIE)?.value;
  const token = isValidGuestToken(existing) ? existing : newGuestToken();
  const issued = token !== existing;
  const hash = hashGuestToken(token);

  try {
    let player = await findPlayerByHash(hash);
    if (code) {
      player = await bindPlayer({ code, group, hash, device, userAgent: ua });
    } else if (player) {
      await touchPlayer(player.code, device, ua);
    } else {
      return NextResponse.json({ error: "UNBOUND" }, { status: 401 });
    }
    const res = NextResponse.json({
      ok: true,
      code: player.code,
      group: player.group,
      device: player.device ?? device,
    });
    if (issued) {
      res.cookies.set(GUEST_COOKIE, token, guestCookieOptions(new URL(request.url).protocol === "https:"));
    }
    return res;
  } catch (error) {
    return NextResponse.json({ error: "WRITE_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}

export async function GET() {
  if (!pilotStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  const jar = await cookies();
  const token = jar.get(GUEST_COOKIE)?.value;
  if (!isValidGuestToken(token)) return NextResponse.json({ player: null });
  try {
    const player = await findPlayerByHash(hashGuestToken(token));
    return NextResponse.json({ player: player ? { code: player.code, group: player.group } : null });
  } catch (error) {
    return NextResponse.json({ error: "READ_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}
