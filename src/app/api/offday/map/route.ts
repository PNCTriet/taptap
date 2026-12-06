import { NextResponse, type NextRequest } from "next/server";
import { offdayAdminMapSchema, applyCalibration } from "@/features/offday/admin/schema";
import { getSession } from "@/server/auth/session";
import { offdayStoreReady, readSharedMap, writeSharedMap } from "@/server/offday/map-store";

export const dynamic = "force-dynamic";

/** Public: the calibrated Off Day map (pins, GPS, NFC photos) every visitor's phone reads. */
export async function GET() {
  try {
    const document = await readSharedMap();
    return NextResponse.json({ document, shared: offdayStoreReady() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ document: null, shared: false }, { headers: { "Cache-Control": "no-store" } });
  }
}

/** Platform admins only: publish the map document edited on /admin/map. */
export async function PUT(request: NextRequest) {
  const { isPlatformAdmin } = await getSession();
  if (!isPlatformAdmin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  if (!offdayStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "BAD_JSON" }, { status: 400 });
  }
  const parsed = offdayAdminMapSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json({ error: "INVALID", detail: issue ? `${issue.path.join(".")}: ${issue.message}` : "" }, { status: 400 });
  }
  try {
    const document = applyCalibration(parsed.data);
    await writeSharedMap(document);
    return NextResponse.json({ ok: true, updatedAt: document.updatedAt });
  } catch (error) {
    return NextResponse.json({ error: "WRITE_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}
