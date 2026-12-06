import "server-only";
import { getEnvStatus } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { parseAdminMapJson, type OffdayAdminMapDocument } from "@/features/offday/admin/schema";

/**
 * Shared Off Day admin map. The admin page used to keep it in one browser's localStorage, so
 * visitors' phones never saw the calibration. It now lives in a public Supabase Storage bucket
 * (no SQL migration needed): the server writes with the service role, anyone may read.
 */
export const OFFDAY_BUCKET = "offday";
const MAP_OBJECT = "admin-map.json";

export function offdayStoreReady(): boolean {
  const env = getEnvStatus();
  return env.publicEnvConfigured && env.serverEnvConfigured;
}

let bucketChecked = false;

async function ensureBucket() {
  if (bucketChecked) return;
  const supabase = createAdminSupabaseClient();
  const { data } = await supabase.storage.getBucket(OFFDAY_BUCKET);
  if (!data) {
    const { error } = await supabase.storage.createBucket(OFFDAY_BUCKET, {
      public: true,
      fileSizeLimit: 6 * 1024 * 1024,
    });
    if (error && !/exist/i.test(error.message)) throw new Error(error.message);
  }
  bucketChecked = true;
}

export async function readSharedMap(): Promise<OffdayAdminMapDocument | null> {
  if (!offdayStoreReady()) return null;
  const supabase = createAdminSupabaseClient();
  const { data, error } = await supabase.storage.from(OFFDAY_BUCKET).download(MAP_OBJECT);
  if (error || !data) return null;
  const parsed = parseAdminMapJson(await data.text());
  return parsed.ok ? parsed.document : null;
}

export async function writeSharedMap(doc: OffdayAdminMapDocument): Promise<void> {
  await ensureBucket();
  const supabase = createAdminSupabaseClient();
  const body = new Blob([JSON.stringify(doc)], { type: "application/json" });
  const { error } = await supabase.storage
    .from(OFFDAY_BUCKET)
    .upload(MAP_OBJECT, body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function uploadNfcPhoto(animalId: string, file: Blob): Promise<string> {
  const ext = IMAGE_TYPES[file.type];
  if (!ext) throw new Error("Only JPEG, PNG or WebP photos");
  await ensureBucket();
  const supabase = createAdminSupabaseClient();
  const path = `nfc/${animalId}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from(OFFDAY_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(error.message);
  return supabase.storage.from(OFFDAY_BUCKET).getPublicUrl(path).data.publicUrl;
}
