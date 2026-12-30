import { NextResponse, type NextRequest } from "next/server";
import { eventsCsv, playersCsv, samplePilotData } from "@/lib/offday/pilot";
import { getSession } from "@/server/auth/session";
import { listEvents, listPlayers, pilotStoreReady } from "@/server/offday/pilot-store";

export const dynamic = "force-dynamic";

/** Platform admins: CSV by player code. No email, phone, or real names. */
export async function GET(request: NextRequest) {
  const { isPlatformAdmin } = await getSession();
  if (!isPlatformAdmin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const kind = request.nextUrl.searchParams.get("kind") === "events" ? "events" : "players";
  const sample = request.nextUrl.searchParams.get("sample") === "1";
  try {
    const data = sample ? samplePilotData() : null;
    if (!sample && !pilotStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
    const players = data ? data.players : await listPlayers();
    const events = data ? data.events : await listEvents();
    const csv = kind === "events" ? eventsCsv(events) : playersCsv(players, events);
    const filename = sample
      ? `offday-pilot01-SAMPLE-${kind}.csv`
      : `offday-pilot01-${kind}.csv`;
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "READ_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}
