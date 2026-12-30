import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { buildLiveRows, compareGroups, parsePilotCode, parsePilotGroup, samplePilotData } from "@/lib/offday/pilot";
import { getSession } from "@/server/auth/session";
import { assignPlayer, listEvents, listPlayers, pilotStoreReady } from "@/server/offday/pilot-store";

export const dynamic = "force-dynamic";

const assignSchema = z.object({
  code: z.string().max(8),
  group: z.string().max(4).nullable(),
});

/** Platform admins: live roster + A/B comparison. `?sample=1` returns labelled fake data. */
export async function GET(request: NextRequest) {
  const { isPlatformAdmin } = await getSession();
  if (!isPlatformAdmin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const sample = request.nextUrl.searchParams.get("sample") === "1";
  if (sample) {
    const data = samplePilotData();
    return NextResponse.json(
      {
        sample: true,
        live: buildLiveRows(data.players, data.events),
        compare: compareGroups(data.players, data.events),
        players: data.players,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  if (!pilotStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  try {
    const [players, events] = await Promise.all([listPlayers(), listEvents()]);
    return NextResponse.json(
      {
        sample: false,
        live: buildLiveRows(players, events),
        compare: compareGroups(players, events),
        players,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json({ error: "READ_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}

/** Platform admins: set or correct a player's group. */
export async function PATCH(request: NextRequest) {
  const { isPlatformAdmin } = await getSession();
  if (!isPlatformAdmin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  if (!pilotStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  const parsed = assignSchema.safeParse(await request.json().catch(() => null));
  const code = parsePilotCode(parsed.success ? parsed.data.code : null);
  if (!parsed.success || !code) return NextResponse.json({ error: "INVALID" }, { status: 400 });
  const group = parsed.data.group == null || parsed.data.group === "" ? null : parsePilotGroup(parsed.data.group);
  if (parsed.data.group && !group) return NextResponse.json({ error: "INVALID" }, { status: 400 });
  try {
    await assignPlayer(code, group);
    return NextResponse.json({ ok: true, code, group });
  } catch (error) {
    return NextResponse.json({ error: "WRITE_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}
