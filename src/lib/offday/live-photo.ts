/** Plays the second before the shutter, back and forth, around the real photo. */
import { loadPicture, type Picture } from "./canvas-kit";
import type { StationShots } from "./shots-store";

export type LivePhoto = { photos: Picture[]; burst: Picture[] };

export async function loadLivePhoto(shots: StationShots): Promise<LivePhoto> {
  const load = async (list: string[]) => (await Promise.all(list.map(loadPicture))).filter((p): p is Picture => p !== null);
  const [photos, burst] = await Promise.all([load(shots.photos), load(shots.burst)]);
  return { photos, burst };
}

/** Still for 1.2 s, then 1.8 s of movement, twice in a 6 s loop. A photobooth strip flips its shots instead. */
export function liveFrame(live: LivePhoto, t: number): Picture | null {
  const still = live.photos[0] ?? null;
  if (live.photos.length > 1) return live.photos[Math.floor(t / 0.5 + 1e-6) % live.photos.length]!;
  const n = live.burst.length;
  if (n < 2) return still;
  const beat = t % 3;
  if (beat < 1.2) return still;
  const phase = (beat - 1.2) / 1.8;
  const back = phase < 0.5 ? 1 - phase * 2 : phase * 2 - 1;
  return live.burst[Math.min(n - 1, Math.floor(back * n))]!;
}
