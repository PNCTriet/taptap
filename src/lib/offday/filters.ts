/**
 * Three Off Day camera filters:
 * 1. Yellow frame with animal stickers along the top and bottom.
 * 2. Yellow field with the live photo clipped inside the animal silhouette.
 * 3. Full photo with scattered yellow animal stickers around the edges.
 */
import { ANIMAL_IDS, OFFDAY_INK, OFFDAY_YELLOW, maskSrc, outlineSrc, stickerSrc } from "@/data/offday/stickers";

import type { TemplateId } from "./templates";

export type FilterMode = "frame" | "mask" | "scatter";
/** What the camera can make: an instant print for the wrap, the three filters, or the template this station opens. */
export type PhotoMode = "print" | FilterMode | TemplateId;

export const PHOTO_MODES: FilterMode[] = ["frame", "mask", "scatter"];

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) * 0.18, dw, dh);
}

async function drawSticker(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, rot = 0) {
  const img = await loadImg(stickerSrc(id));
  if (!img) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

export async function renderFilterShot(photoSrc: string, animalId: string, mode: FilterMode): Promise<string> {
  const photo = await loadImg(photoSrc);
  if (!photo) return photoSrc;
  const w = 1080;
  const h = 1440;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return photoSrc;

  if (mode === "mask") {
    ctx.fillStyle = OFFDAY_YELLOW;
    ctx.fillRect(0, 0, w, h);
    const sil = await loadImg(maskSrc(animalId));
    const outline = await loadImg(outlineSrc(animalId));
    if (sil) {
      const mask = document.createElement("canvas");
      mask.width = w;
      mask.height = h;
      const m = mask.getContext("2d");
      if (m) {
        const size = Math.min(w, h) * 0.78;
        m.drawImage(sil, (w - size) / 2, (h - size) / 2, size, size);
        const cut = document.createElement("canvas");
        cut.width = w;
        cut.height = h;
        const p = cut.getContext("2d");
        if (p) {
          cover(p, photo, 0, 0, w, h);
          p.globalCompositeOperation = "destination-in";
          p.drawImage(mask, 0, 0);
          ctx.drawImage(cut, 0, 0);
        }
        if (outline) ctx.drawImage(outline, (w - size) / 2, (h - size) / 2, size, size);
      }
    } else {
      cover(ctx, photo, 0, 0, w, h);
    }
    return c.toDataURL("image/jpeg", 0.9);
  }

  cover(ctx, photo, 0, 0, w, h);

  if (mode === "frame") {
    ctx.fillStyle = OFFDAY_YELLOW;
    ctx.fillRect(0, 0, w, 168);
    ctx.fillRect(0, h - 168, w, 168);
    ctx.strokeStyle = OFFDAY_INK;
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    const ids = [animalId, ...ANIMAL_IDS.filter((id) => id !== animalId)];
    for (let i = 0; i < 5; i++) {
      await drawSticker(ctx, ids[i % ids.length]!, 120 + i * 210, 92, 150, i % 2 ? 8 : -8);
      await drawSticker(ctx, ids[(i + 3) % ids.length]!, 120 + i * 210, h - 92, 150, i % 2 ? -10 : 10);
    }
  } else {
    const spots: Array<[string, number, number, number, number]> = [
      [animalId, 140, 150, 210, -16],
      ["voi", 940, 160, 200, 14],
      ["ngua", 160, 1280, 200, 12],
      ["soc", 930, 1270, 190, -10],
      ["gaumeo", 120, 720, 160, 8],
      ["casau", 960, 740, 180, -12],
      ["meerkat", 540, 120, 150, 6],
      ["hama", 540, 1320, 170, -6],
    ];
    for (const [id, x, y, size, rot] of spots) await drawSticker(ctx, id, x, y, size, rot);
    ctx.strokeStyle = OFFDAY_INK;
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, w - 36, h - 36);
  }

  return c.toDataURL("image/jpeg", 0.9);
}
