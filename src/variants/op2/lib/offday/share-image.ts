/** Download a data URL, and share it through the Web Share API when the browser can. */

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export type ShareOutcome = "shared" | "downloaded" | "cancelled";

/**
 * Share the image as a file. If the browser has no share sheet, or it cannot
 * attach files, the image downloads instead.
 */
export async function shareImage(
  dataUrl: string,
  opts: { title: string; text: string; filename: string }
): Promise<ShareOutcome> {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], opts.filename, { type: blob.type || "image/jpeg" });
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (typeof nav.share === "function") {
      const payload: ShareData = { files: [file], title: opts.title, text: opts.text };
      const filesOk = !nav.canShare || nav.canShare({ files: [file] });
      if (filesOk) {
        await nav.share(payload);
        return "shared";
      }
    }
  } catch (err) {
    if ((err as { name?: string }).name === "AbortError") return "cancelled";
  }
  downloadDataUrl(dataUrl, opts.filename);
  return "downloaded";
}
