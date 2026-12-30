import { NextResponse, type NextRequest } from "next/server";
import { trackUploadSchema, type OffdayTrackLog } from "@/lib/offday/tracklog";
import { getSession } from "@/server/auth/session";
import { resolveOffdayWriter } from "@/server/offday/pilot-identity";
import { readTrackLogs, trackStoreReady, writeTrackLog } from "@/server/offday/track-store";

export const dynamic = "force-dynamic";

/** Signed-in users and Pilot 01 guests: save this visit's GPS tracklog (one object per writer and visit). */
export async function POST(request: NextRequest) {
  const writer = await resolveOffdayWriter();
  if (!writer) return NextResponse.json({ error: "SIGN_IN" }, { status: 401 });
  const { isPlatformAdmin } = await getSession();
  if (!trackStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "BAD_JSON" }, { status: 400 });
  }
  const parsed = trackUploadSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400 });
  const log: OffdayTrackLog = {
    userId: writer.userId,
    name: writer.name,
    email: writer.email,
    source: parsed.data.source === "admin" && isPlatformAdmin ? "admin" : "visitor",
    startedAt: parsed.data.startedAt,
    finishedAt: parsed.data.finishedAt,
    updatedAt: new Date().toISOString(),
    points: [...parsed.data.points].sort((a, b) => a.t - b.t),
  };
  try {
    await writeTrackLog(log);
    return NextResponse.json({ ok: true, points: log.points.length });
  } catch (error) {
    return NextResponse.json({ error: "WRITE_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}

/** Platform admins only: every saved tracklog. */
export async function GET() {
  const { isPlatformAdmin } = await getSession();
  if (!isPlatformAdmin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  if (!trackStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  try {
    const logs = await readTrackLogs();
    return NextResponse.json({ logs }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: "READ_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}
