/** Makes the files people post: 4:5 H.264 MP4 loops, or stills. Everything is built on the phone. */
import { FPS, LOOP_S } from "@/features/offday/carousel/plan";
import { canvasToBlob } from "@/features/offday/wrapped/paint";
import { makeCanvas } from "@/lib/offday/canvas-kit";

export type FramePainter = (ctx: CanvasRenderingContext2D, t: number) => void;

const BITRATE = 8_000_000;

export async function canMakeClips(width: number, height: number): Promise<boolean> {
  try {
    const { canEncodeVideo } = await import("mediabunny");
    return await canEncodeVideo("avc", { width, height, bitrate: BITRATE });
  } catch {
    return false;
  }
}

/** A clip as MP4, frame by frame, so a slow phone gives the same clip as a fast one. */
export async function makeClip(width: number, height: number, paint: FramePainter, onProgress?: (u: number) => void, seconds = LOOP_S): Promise<Blob> {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output } = await import("mediabunny");
  const made = makeCanvas(width, height);
  if (!made) throw new Error("canvas");
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const source = new CanvasSource(made.canvas, { codec: "avc", bitrate: BITRATE, keyFrameInterval: 1 });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  const frames = Math.round(seconds * FPS);
  for (let i = 0; i < frames; i++) {
    paint(made.ctx, i / FPS);
    await source.add(i / FPS, 1 / FPS);
    if (i % 6 === 0) {
      onProgress?.(i / frames);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
  }
  await output.finalize();
  if (!target.buffer) throw new Error("empty");
  return new Blob([target.buffer], { type: "video/mp4" });
}

export async function makeStill(width: number, height: number, paint: FramePainter, at = 0): Promise<Blob> {
  const made = makeCanvas(width, height);
  if (!made) throw new Error("canvas");
  paint(made.ctx, at);
  return canvasToBlob(made.canvas);
}

/** Share sheet with all files where the phone has one ("Save to Photos", Instagram), else plain downloads. */
export async function shareFiles(files: File[], title: string): Promise<"shared" | "saved" | "cancelled"> {
  if (navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    await new Promise((resolve) => window.setTimeout(resolve, 300));
  }
  return "saved";
}
