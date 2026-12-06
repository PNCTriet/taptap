import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

/**
 * Visitors' drawings and photos (signed-in users), so organisers can review a test day.
 * PRIVATE bucket: only the server (service role) writes, only platform admins read back
 * through /api/offday/report. One folder per user: `<userId>/drawing__<animalId>.json`, `<userId>/state.json`.
 */
export const MEDIA_BUCKET = "offday-media";

export type StoredDrawing = {
  userId: string;
  name: string;
  email: string | null;
  animalId: string;
  dataUrl: string;
  photoDataUrl?: string;
  filterId?: string;
  durationSec: number;
  autoSubmit: boolean;
  createdAt: string;
  updatedAt: string;
};
export type StoredState = {
  userId: string;
  name: string;
  email: string | null;
  order: string[];
  visited: Record<string, string>;
  updatedAt: string;
};

let bucketChecked = false;
async function ensureBucket() {
  if (bucketChecked) return;
  const supabase = createAdminSupabaseClient();
  const { data } = await supabase.storage.getBucket(MEDIA_BUCKET);
  if (!data) {
    const { error } = await supabase.storage.createBucket(MEDIA_BUCKET, { public: false, fileSizeLimit: 8 * 1024 * 1024 });
    if (error && !/exist/i.test(error.message)) throw new Error(error.message);
  }
  bucketChecked = true;
}

async function put(path: string, value: unknown) {
  await ensureBucket();
  const supabase = createAdminSupabaseClient();
  const body = new Blob([JSON.stringify(value)], { type: "application/json" });
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}

export function writeDrawing(d: StoredDrawing) {
  return put(`${d.userId}/drawing__${d.animalId}.json`, d);
}
export function writeState(s: StoredState) {
  return put(`${s.userId}/state.json`, s);
}

/** Everything stored, for the admin report. */
export async function readAllMedia(): Promise<{ drawings: StoredDrawing[]; states: StoredState[] }> {
  await ensureBucket();
  const supabase = createAdminSupabaseClient();
  const bucket = supabase.storage.from(MEDIA_BUCKET);
  const { data: folders, error } = await bucket.list("", { limit: 1000 });
  if (error) throw new Error(error.message);
  const drawings: StoredDrawing[] = [];
  const states: StoredState[] = [];
  await Promise.all(
    (folders ?? []).map(async (folder) => {
      const { data: files } = await bucket.list(folder.name, { limit: 100 });
      await Promise.all(
        (files ?? []).map(async (file) => {
          const { data } = await bucket.download(`${folder.name}/${file.name}`);
          if (!data) return;
          try {
            const value = JSON.parse(await data.text());
            if (file.name === "state.json") states.push(value as StoredState);
            else if (file.name.startsWith("drawing__")) drawings.push(value as StoredDrawing);
          } catch {
            /* skip unreadable */
          }
        })
      );
    })
  );
  return { drawings, states };
}
