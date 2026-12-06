import { NextResponse, type NextRequest } from "next/server";
import { trackUploadSchema, type OffdayTrackLog } from "@/lib/offday/tracklog";
import { getSession } from "@/server/auth/session";
import { readTrackLogs, trackStoreReady, writeTrackLog } from "@/server/offday/track-store";

export const dynamic = "force-dynamic";

/** Signed-in users: save this visit's GPS tracklog (one object per user and visit, overwritten as it grows). */
export async function POST(request: NextRequest) {
  const { user, isPlatformAdmin } = await getSession();
  if (!user) return NextResponse.json({ error: "SIGN_IN" }, { status: 401 });
  if (!trackStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "BAD_JSON" }, { status: 400 });
  }
  const parsed = trackUploadSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400 });
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const log: OffdayTrackLog = {
    userId: user.id,
    name: String(meta.full_name || meta.name || user.email?.split("@")[0] || "").slice(0, 80),
    email: user.email ?? null,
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
