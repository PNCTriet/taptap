import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { offdayStoreReady } from "@/server/offday/map-store";
import type { OffdayTrackLog } from "@/lib/offday/tracklog";

/**
 * GPS tracklogs of every signed-in visitor and of the admin's field walks. Location history is
 * personal data, so it lives in a PRIVATE bucket (not the public "offday" one): only the server
 * (service role) writes it and only platform admins read it back through /api/offday/track.
 * No SQL migration: the bucket is created on first write.
 */
export const TRACK_BUCKET = "offday-tracks";
const LIST_LIMIT = 500;

let bucketChecked = false;

async function ensureBucket() {
  if (bucketChecked) return;
  const supabase = createAdminSupabaseClient();
  const { data } = await supabase.storage.getBucket(TRACK_BUCKET);
  if (!data) {
    const { error } = await supabase.storage.createBucket(TRACK_BUCKET, { public: false, fileSizeLimit: 4 * 1024 * 1024 });
    if (error && !/exist/i.test(error.message)) throw new Error(error.message);
  }
  bucketChecked = true;
}

function objectName(log: Pick<OffdayTrackLog, "userId" | "startedAt" | "source">) {
  return `${log.source}__${log.userId}__${log.startedAt}.json`;
}

export function trackStoreReady() {
  return offdayStoreReady();
}

export async function writeTrackLog(log: OffdayTrackLog): Promise<void> {
  await ensureBucket();
  const supabase = createAdminSupabaseClient();
  const body = new Blob([JSON.stringify(log)], { type: "application/json" });
  const { error } = await supabase.storage
    .from(TRACK_BUCKET)
    .upload(objectName(log), body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}

/** Newest first, at most LIST_LIMIT logs. */
export async function readTrackLogs(): Promise<OffdayTrackLog[]> {
  await ensureBucket();
  const supabase = createAdminSupabaseClient();
  const { data, error } = await supabase.storage
    .from(TRACK_BUCKET)
    .list("", { limit: LIST_LIMIT, sortBy: { column: "updated_at", order: "desc" } });
  if (error) throw new Error(error.message);
  const files = (data ?? []).filter((file) => file.name.endsWith(".json"));
  const logs = await Promise.all(
    files.map(async (file) => {
      const { data: blob } = await supabase.storage.from(TRACK_BUCKET).download(file.name);
      if (!blob) return null;
      try {
        return JSON.parse(await blob.text()) as OffdayTrackLog;
      } catch {
        return null;
      }
    })
  );
  return logs.filter((log): log is OffdayTrackLog => !!log);
}
