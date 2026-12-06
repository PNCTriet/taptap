import { NextResponse, type NextRequest } from "next/server";
import { getAnimal } from "@/data/offday/animals";
import { getSession } from "@/server/auth/session";
import { offdayStoreReady, uploadNfcPhoto } from "@/server/offday/map-store";

export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;

/** Platform admins only: upload a field photo of where an enclosure's NFC tag is placed. */
export async function POST(request: NextRequest) {
  const { isPlatformAdmin } = await getSession();
  if (!isPlatformAdmin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  if (!offdayStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const animalId = String(form?.get("animalId") ?? "");
  if (!getAnimal(animalId)) return NextResponse.json({ error: "UNKNOWN_ENCLOSURE" }, { status: 400 });
  if (!(file instanceof Blob) || file.size === 0) return NextResponse.json({ error: "NO_FILE" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "TOO_LARGE" }, { status: 413 });
  try {
    const url = await uploadNfcPhoto(animalId, file);
    return NextResponse.json({ url });
  } catch (error) {
    return NextResponse.json({ error: "UPLOAD_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}
