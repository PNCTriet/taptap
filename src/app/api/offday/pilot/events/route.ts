import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { dedupeEvents, isPilotEventType, parseEntrySrc } from "@/lib/offday/pilot";
import { hashGuestToken, readGuestToken } from "@/server/offday/pilot-identity";
import { findPlayerByHash, insertEvents, pilotStoreReady, touchPlayer } from "@/server/offday/pilot-store";
import { summarizeUserAgent } from "@/lib/offday/pilot";

export const dynamic = "force-dynamic";

const eventSchema = z.object({
  id: z.string().min(8).max(80),
  type: z.string().min(1).max(40),
  t: z.number().finite(),
  stationId: z.string().max(40).optional(),
  src: z.string().max(16).optional(),
  step: z.string().max(40).optional(),
  payload: z.record(z.unknown()).optional(),
});

const bodySchema = z.object({
  events: z.array(eventSchema).max(50),
});

async function readBody(request: NextRequest): Promise<unknown> {
  const text = await request.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Pilot phones: append measurement events. Cookie identifies the player. Deduped by client id. */
export async function POST(request: NextRequest) {
  if (!pilotStoreReady()) return NextResponse.json({ error: "STORE_NOT_CONFIGURED" }, { status: 503 });
  const token = await readGuestToken();
  if (!token) return NextResponse.json({ error: "UNBOUND" }, { status: 401 });
  const parsed = bodySchema.safeParse(await readBody(request));
  if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400 });

  try {
    const player = await findPlayerByHash(hashGuestToken(token));
    if (!player) return NextResponse.json({ error: "UNBOUND" }, { status: 401 });
    const ua = request.headers.get("user-agent") ?? "";
    await touchPlayer(player.code, summarizeUserAgent(ua), ua);
    const events = dedupeEvents(parsed.data.events)
      .filter((event) => isPilotEventType(event.type))
      .map((event) => ({
        id: event.id,
        type: event.type,
        t: event.t,
        stationId: event.stationId,
        src: event.src ? parseEntrySrc(event.src) : undefined,
        step: event.step,
        payload: event.payload as Record<string, unknown> | undefined,
      }));
    const result = await insertEvents(player, events);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json({ error: "WRITE_FAILED", detail: (error as Error).message }, { status: 500 });
  }
}
