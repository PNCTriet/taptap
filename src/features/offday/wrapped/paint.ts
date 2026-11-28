import { ANIMALS, getAnimal, type OffdayAnimal } from "@/data/offday/animals";
import { cellPosition, MAP_IMAGE } from "@/lib/offday/map";
import { isBlankDrawing } from "@/lib/offday/drawing";
import type { OffdayState } from "@/lib/offday/state";
import { wrappedCopy, type WrappedLocale } from "@/features/offday/wrapped/copy";
import { computeTour, formatCount, formatKm, type OffdayTour } from "@/features/offday/wrapped/tour";

export type WrappedLayout = "grid" | "map";

export const EXPORT_WIDTH = 720;
export const EXPORT_HEIGHT = 1280;
export const MAP_SRC = MAP_IMAGE;

type MapPoint = { x: number; y: number };

export type ExportAssets = {
  tour: OffdayTour;
  map: HTMLImageElement | null;
  images: Record<string, HTMLImageElement>;
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image"));
    image.src = src;
  });
}

export async function loadExportAssets(state: OffdayState): Promise<ExportAssets> {
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }
  const tour = computeTour(state);
  let map: HTMLImageElement | null = null;
  try {
    map = await loadImage(MAP_SRC);
  } catch {
    map = null;
  }
  const images: Record<string, HTMLImageElement> = {};
  for (const id of Object.keys(state.drawings)) {
    const src = state.drawings[id]?.dataUrl;
    if (!src) continue;
    try {
      images[id] = await loadImage(src);
    } catch {
      // A broken drawing still leaves the enclosure outline.
    }
  }
  return { tour, map, images };
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function seededRand(seed: number): number {
  const x = Math.sin((seed + 1) * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function cellPercent(animal: OffdayAnimal): MapPoint {
  return cellPosition(animal);
}

function tracePartial(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  portion: number
): { x: number; y: number } | null {
  if (points.length < 2) return points[0] ?? null;
  let total = 0;
  const lengths: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(length);
    total += length;
  }
  const need = Math.max(0, Math.min(1, portion)) * total;
  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  let drawn = 0;
  let head = points[0]!;
  for (let i = 0; i < lengths.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const length = lengths[i] ?? 0;
    if (drawn + length <= need) {
      ctx.lineTo(b.x, b.y);
      drawn += length;
      head = b;
    } else {
      const t = length ? (need - drawn) / length : 0;
      head = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      ctx.lineTo(head.x, head.y);
      break;
    }
  }
  ctx.stroke();
  return head;
}

function drawOrganicPen(
  ctx: CanvasRenderingContext2D,
  drawn: boolean,
  seed: number
) {
  const count = 7;
  const pts: MapPoint[] = [];
  const aspect = 0.5 + seededRand(seed * 3 + 1) * 0.24;
  const pw = 42;
  const ph = 30;
  for (let i = 0; i < count; i++) {
    let angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    angle += (seededRand(seed * 13 + i) - 0.5) * 0.38;
    let wobble = 0.55 + seededRand(seed * 11 + i * 17) * 0.58;
    if (seededRand(seed * 19 + i * 7) > 0.42) wobble *= 0.58;
    if (seededRand(seed * 29 + i * 3) > 0.72) wobble *= 1.25;
    pts.push({
      x: Math.cos(angle) * (pw / 2) * wobble,
      y: Math.sin(angle) * (ph / 2) * wobble * (aspect / 0.65),
    });
  }
  const at = (index: number) => pts[(index + pts.length) % pts.length]!;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    if (i === 0) ctx.moveTo(p1.x, p1.y);
    ctx.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y
    );
  }
  ctx.closePath();
  if (drawn) {
    ctx.fillStyle = seed % 2 ? "rgba(190, 230, 170, 0.18)" : "rgba(255, 242, 160, 0.18)";
    ctx.fill();
    ctx.strokeStyle = seed % 2 ? "rgba(122, 154, 92, 0.75)" : "rgba(160, 130, 60, 0.75)";
    ctx.lineWidth = 1.3;
    ctx.setLineDash([]);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(140, 140, 130, 0.7)";
    ctx.lineWidth = 1.1;
    ctx.setLineDash([2.5, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function paintExportFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: OffdayState,
  assets: ExportAssets,
  layout: WrappedLayout,
  locale: WrappedLocale,
  progress: number
) {
  const copy = wrappedCopy(locale);
  const display = '"Baloo 2", "Be Vietnam Pro", sans-serif';
  const body = '"Be Vietnam Pro", sans-serif';
  const tour = assets.tour;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#111111";
  ctx.font = `700 36px ${display}`;
  ctx.fillText(copy.experience, width / 2, 58);
  ctx.font = `600 18px ${body}`;
  ctx.fillText(copy.venueLine, width / 2, 88);

  const contentTop = 96;
  let footerY = height - 150;

  if (layout === "map") {
    const mx = 20;
    const my = contentTop;
    const mw = width - 40;
    const mh = height - 170 - contentTop - 8;
    const labelSpace = 18;
    ctx.save();
    roundedRect(ctx, mx, my, mw, mh, 22);
    ctx.clip();
    if (assets.map) ctx.drawImage(assets.map, mx, my, mw, mh);
    else {
      ctx.fillStyle = "#fff";
      ctx.fillRect(mx, my, mw, mh);
    }
    const project = (point: MapPoint) => ({
      x: mx + 8 + (point.x / 100) * (mw - 16),
      y: my + 10 + (point.y / 100) * (mh - 20 - labelSpace),
    });
    if (tour.route.length > 1) {
      const pixels = tour.route.map(project);
      ctx.strokeStyle = "#ff6a00";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const head = tracePartial(ctx, pixels, progress);
      if (head && progress > 0.02 && progress < 0.995) {
        ctx.beginPath();
        ctx.fillStyle = "#1A73E8";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        ctx.arc(head.x, head.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ANIMALS.forEach((animal, index) => {
      const percent = cellPercent(animal);
      const point = project(percent);
      const hasInk = Boolean(state.drawings[animal.id] && !isBlankDrawing(state.drawings[animal.id]?.dataUrl));
      const bob = hasInk ? Math.sin(progress * Math.PI * 2 + index * 0.7) * 4 : 0;
      ctx.save();
      ctx.translate(point.x, point.y + bob);
      ctx.rotate(((((index * 23) % 13) - 6) * Math.PI) / 180);
      drawOrganicPen(ctx, hasInk, index);
      ctx.restore();
      const image = assets.images[animal.id];
      if (hasInk && image) {
        ctx.drawImage(image, point.x - 17, point.y - 16 + bob, 34, 30);
      }
      const label = animal.short[locale];
      ctx.font = `700 10px ${body}`;
      ctx.textAlign = "center";
      const textWidth = ctx.measureText(label).width;
      const labelY = Math.min(my + mh - 8, Math.max(my + 14, point.y + 22 + bob));
      const labelX = Math.min(mx + mw - textWidth / 2 - 8, Math.max(mx + textWidth / 2 + 8, point.x));
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      roundedRect(ctx, labelX - textWidth / 2 - 5, labelY - 10, textWidth + 10, 14, 6);
      ctx.fill();
      ctx.fillStyle = hasInk ? "#ff6a00" : "#6b7280";
      ctx.fillText(label, labelX, labelY);
    });
    ctx.restore();
  } else {
    const drawn = tour.order
      .map((id) => getAnimal(id))
      .filter((animal): animal is OffdayAnimal => Boolean(animal));
    const count = drawn.length;
    const cols = 3;
    const rows = Math.max(1, Math.ceil(count / cols));
    const gap = 16;
    const labelH = 32;
    const padX = 36;
    const packGap = 28;
    const footerBlock = 34 + 12 + 58;
    const minTop = contentTop + 8;
    const maxBottom = height - 56;
    const avail = maxBottom - minTop;
    const maxGridH = Math.max(80, avail - packGap - footerBlock);
    const cellW = (width - padX * 2 - gap * (cols - 1)) / cols;
    const cell = Math.max(72, Math.min(cellW, 260));
    const gridW = cols * cell + (cols - 1) * gap;
    const ox = (width - gridW) / 2;
    let cellHeight = (maxGridH - (rows - 1) * gap - rows * labelH) / rows;
    const maxAspect = rows <= 2 ? 1.32 : rows <= 3 ? 1.18 : 1.05;
    cellHeight = Math.min(cellHeight, cell * maxAspect);
    if (cellHeight < cell * 0.88) {
      cellHeight = Math.max(64, (maxGridH - (rows - 1) * gap - rows * labelH) / rows);
    }
    let gridH = rows * (cellHeight + labelH) + (rows - 1) * gap;
    if (gridH > maxGridH) {
      cellHeight = Math.max(56, (maxGridH - (rows - 1) * gap - rows * labelH) / rows);
      gridH = rows * (cellHeight + labelH) + (rows - 1) * gap;
    }
    const packH = gridH + packGap + footerBlock;
    const oy = packH < avail ? minTop + (avail - packH) * 0.42 : minTop;
    footerY = oy + gridH + packGap;
    const lastCount = count % cols === 0 ? cols : count % cols;
    const lastOffset = ((cols - lastCount) * (cell + gap)) / 2;
    drawn.forEach((animal, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const last = row === rows - 1 && count > 0;
      const x = ox + col * (cell + gap) + (last ? lastOffset : 0);
      const y = oy + row * (cellHeight + labelH + gap);
      const bob = Math.sin(progress * Math.PI * 2 + index * 0.5) * 3;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 3;
      const empty = isBlankDrawing(state.drawings[animal.id]?.dataUrl);
      if (empty) ctx.setLineDash([6, 5]);
      roundedRect(ctx, x, y + bob, cell, cellHeight, 14);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      const image = assets.images[animal.id];
      if (image) {
        const size = Math.min(cell, cellHeight) * 0.82;
        ctx.drawImage(image, x + (cell - size) / 2, y + (cellHeight - size) / 2 + bob, size, size);
      }
      ctx.fillStyle = "#333333";
      ctx.font = `600 18px ${body}`;
      ctx.textAlign = "center";
      ctx.fillText(animal.short[locale], x + cell / 2, y + cellHeight + 22 + bob);
    });
    if (!count) {
      ctx.fillStyle = "#999999";
      ctx.font = `16px ${body}`;
      ctx.fillText(copy.emptyDrawings, width / 2, minTop + maxGridH / 2);
      footerY = minTop + maxGridH + packGap;
    }
  }

  const title = tour.titles[0]?.name[locale] ?? "";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#111111";
  ctx.font = `700 26px ${display}`;
  ctx.fillText(title, width / 2, footerY + 26);
  const values = [
    formatKm(tour.distanceMeters, locale),
    formatCount(tour.steps, locale),
    `${tour.count}/${ANIMALS.length}`,
  ];
  const labels = [copy.statDistance, copy.statSteps, copy.statPens];
  const columns = [width / 6, width / 2, (width * 5) / 6];
  values.forEach((value, index) => {
    const x = columns[index] ?? width / 2;
    ctx.fillStyle = "#111111";
    ctx.font = `700 28px ${display}`;
    ctx.fillText(value, x, footerY + 70);
    ctx.fillStyle = "#6b6b6b";
    ctx.font = `600 12px ${body}`;
    ctx.fillText(labels[index] ?? "", x, footerY + 90);
  });
  ctx.fillStyle = "#999999";
  ctx.font = `11px ${body}`;
  ctx.fillText(copy.credit, width / 2, height - 24);
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("png"));
    }, "image/png");
  });
}

export function pickRecorderMime(): { mime: string; ext: "mp4" | "webm" } {
  const types = [
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  if (typeof MediaRecorder === "undefined") return { mime: "", ext: "webm" };
  for (const type of types) {
    if (MediaRecorder.isTypeSupported(type)) {
      return { mime: type, ext: type.includes("mp4") ? "mp4" : "webm" };
    }
  }
  return { mime: "", ext: "webm" };
}
