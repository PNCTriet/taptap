import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/server/auth/session";
import { offdayStoreReady, readSharedMap } from "@/server/offday/map-store";
import { readTrackLogs } from "@/server/offday/track-store";
import { readAllMedia } from "@/server/offday/media-store";
import { renderReportHtml, vnDay } from "@/server/offday/report";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Platform admins only: one-page testflight report for a day (?date=YYYY-MM-DD, Vietnam time). Print to PDF. */
export async function GET(request: NextRequest) {
  const { isPlatformAdmin } = await getSession();
  if (!isPlatformAdmin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  if (!offdayStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  const date = request.nextUrl.searchParams.get("date");
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : vnDay(Date.now());
  const [logs, doc, media] = await Promise.all([readTrackLogs(), readSharedMap(), readAllMedia().catch(() => ({ drawings: [], states: [] }))]);
  const html = renderReportHtml({ date: day, logs, doc, drawings: media.drawings, states: media.states });
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
