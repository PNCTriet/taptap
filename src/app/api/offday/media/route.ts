import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAnimal } from "@/data/offday/animals";
import { offdayStoreReady } from "@/server/offday/map-store";
import { writeDrawing, writeState } from "@/server/offday/media-store";
import { resolveOffdayWriter } from "@/server/offday/pilot-identity";

export const dynamic = "force-dynamic";

const dataUrl = (max: number) => z.string().max(max).regex(/^data:image\/(png|jpeg|webp);base64,/);
const bodySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("drawing"),
    animalId: z.string().max(40),
    drawing: z.object({
      dataUrl: dataUrl(3_000_000),
      photoDataUrl: dataUrl(3_000_000).optional(),
      filterId: z.string().max(40).optional(),
      durationSec: z.number().finite().min(0).max(86_400),
      autoSubmit: z.boolean(),
      createdAt: z.string().max(40),
    }),
  }),
  z.object({
    kind: z.literal("state"),
    order: z.array(z.string().max(40)).max(100),
    visited: z.record(z.string().max(40), z.string().max(40)),
  }),
]);

/** Signed-in visitors and Pilot 01 guests: keep drawings / photos and visit progress for the organisers. */
export async function POST(request: NextRequest) {
  const writer = await resolveOffdayWriter();
  if (!writer) return NextResponse.json({ error: "SIGN_IN" }, { status: 401 });
  if (!offdayStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400 });
  const who = {
    userId: writer.userId,
    name: writer.name,
    email: writer.email,
    updatedAt: new Date().toISOString(),
  };
  try {
    if (parsed.data.kind === "drawing") {
      if (!getAnimal(parsed.data.animalId)) return NextResponse.json({ error: "UNKNOWN_ANIMAL" }, { status: 400 });
      await writeDrawing({ ...who, animalId: parsed.data.animalId, ...parsed.data.drawing });
    } else {
      await writeState({ ...who, order: parsed.data.order, visited: parsed.data.visited });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: "WRITE_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}
