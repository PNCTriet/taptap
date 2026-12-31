/**
 * Photo templates, one opened at each station:
 *  - booth: four shots in a row on a photobooth strip, the animal leaning in
 *  - ticket: an entry ticket for that enclosure
 *  - cover: a magazine cover, the logo behind the person
 * The camera preview, the saved picture and the moving clip all use paintTemplate.
 */
import { ANIMAL_IDS } from "@/data/offday/stickers";
import type { AnimalArt } from "./animal-art";
import { WRAP_YELLOW, clock, dayMonth, drawCover, handText, loadPicture, wobblyBox, type Picture } from "./canvas-kit";

export type TemplateId = "booth" | "ticket" | "cover";
export const TEMPLATE_IDS: TemplateId[] = ["booth", "ticket", "cover"];
export const TEMPLATE_W = 1080;
export const TEMPLATE_H = 1350;
export const BOOTH_SHOTS = 4;

const AT: Record<string, TemplateId> = {
  voi: "ticket",
  huou: "booth",
  ngua: "cover",
  hama: "booth",
  tegiac: "ticket",
  gaumeo: "cover",
  huousao: "booth",
  vooc: "cover",
  capybara: "booth",
  soc: "ticket",
  meerkat: "cover",
  casau: "ticket",
};

/** The template a station opens. Easter eggs get the magazine cover. */
export function templateFor(spotId: string): TemplateId {
  return AT[spotId] ?? "cover";
}

export function isTemplate(id: string | undefined): id is TemplateId {
  return TEMPLATE_IDS.includes(id as TemplateId);
}

export type TemplateInfo = {
  name: string;
  at: Date;
  /** 1-based position among the 12 enclosures, null for a hidden spot. */
  place: number | null;
  locale: "en" | "vi";
};

export type TemplateArt = { logo: Picture | null; logoWhite: Picture | null; animal: AnimalArt | null };

export async function loadTemplateArt(animal: Promise<AnimalArt | null>): Promise<TemplateArt> {
  const [logo, logoWhite, art] = await Promise.all([
    loadPicture("/offday/wrap/logo.png"),
    loadPicture("/offday/wrap/logo-trang.png"),
    animal,
  ]);
  return { logo, logoWhite, animal: art };
}

function logoAt(ctx: CanvasRenderingContext2D, logo: Picture | null, x: number, y: number, w: number) {
  if (logo) ctx.drawImage(logo.el, x, y, w, (w * logo.h) / logo.w);
}

function photoBox(ctx: CanvasRenderingContext2D, pic: Picture | null, x: number, y: number, w: number, h: number, r: number, fy?: number) {
  ctx.save();
  wobblyBox(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = "#e9e9e4";
  ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  if (pic) drawCover(ctx, pic, x, y, w, h, fy);
  ctx.restore();
}

/** The animal, standing on (cx, bottom), rocked by `tilt` degrees. */
export function standAnimal(ctx: CanvasRenderingContext2D, art: AnimalArt, cx: number, bottom: number, w: number, tilt = 0, flip = false) {
  const h = (w * art.size.h) / art.size.w;
  ctx.save();
  ctx.translate(cx, bottom);
  ctx.rotate((tilt * Math.PI) / 180);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(art.el, -w / 2, -h, w, h);
  ctx.restore();
}

/** Slow rock, back to 0 every 3 seconds. */
const rock = (t: number, deg: number) => Math.sin((t * Math.PI * 2) / 3) * deg;

function booth(ctx: CanvasRenderingContext2D, art: TemplateArt, info: TemplateInfo, photos: (Picture | null)[], t: number) {
  const vi = info.locale === "vi";
  ctx.fillStyle = WRAP_YELLOW;
  ctx.fillRect(0, 0, TEMPLATE_W, TEMPLATE_H);
  ctx.save();
  ctx.translate(326, 675);
  ctx.rotate(-Math.PI / 180);
  ctx.translate(-270, -629);
  wobblyBox(ctx, 0, 0, 540, 1258, 34);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#000";
  ctx.stroke();
  for (let i = 0; i < BOOTH_SHOTS; i++) photoBox(ctx, photos[i] ?? null, 28, 28 + i * 303, 484, 285, 22, 0.3);
  ctx.restore();
  logoAt(ctx, art.logo, 650, 56, 260);
  handText(ctx, clock(info.at), 650, 286, 96);
  handText(ctx, info.name, 650, 350, 42, { max: 390 });
  handText(ctx, vi ? "xin chụp ké" : "photobombed us", 650, 400, 42, { max: 390 });
  const a = art.animal;
  if (!a) return;
  if (a.id === "huou") standAnimal(ctx, a, 832, 1362, 720, rock(t, 1.2), true);
  else standAnimal(ctx, a, a.photo ? 800 : 820, 1330, a.photo ? 520 : 460, rock(t, 1.6));
}

function ticketPath(ctx: CanvasRenderingContext2D) {
  const [l, r, top, bottom, cut, notch] = [57, 1023, 54, 1300, 984, 52];
  ctx.beginPath();
  ctx.moveTo(l + 40, top + 4);
  ctx.quadraticCurveTo(540, top - 6, r - 40, top);
  ctx.quadraticCurveTo(r, top, r, top + 42);
  ctx.lineTo(r - 2, cut - notch);
  ctx.arc(r, cut, notch, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(r, bottom - 40);
  ctx.quadraticCurveTo(r, bottom, r - 40, bottom);
  ctx.quadraticCurveTo(540, bottom + 6, l + 40, bottom);
  ctx.quadraticCurveTo(l, bottom, l, bottom - 40);
  ctx.lineTo(l, cut + notch);
  ctx.arc(l, cut, notch, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(l, top + 44);
  ctx.quadraticCurveTo(l, top + 4, l + 40, top + 4);
  ctx.closePath();
}

function ticket(ctx: CanvasRenderingContext2D, art: TemplateArt, info: TemplateInfo, photos: (Picture | null)[], t: number) {
  const vi = info.locale === "vi";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, TEMPLATE_W, TEMPLATE_H);
  ticketPath(ctx);
  ctx.fillStyle = WRAP_YELLOW;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#000";
  ctx.stroke();
  ctx.save();
  ctx.setLineDash([22, 18]);
  ctx.lineCap = "round";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(130, 984);
  ctx.lineTo(950, 984);
  ctx.stroke();
  ctx.restore();
  logoAt(ctx, art.logo, 112, 92, 250);
  const no = info.place === null ? (vi ? "Điểm ẩn" : "Hidden spot") : `${vi ? "Chuồng" : "Stop"} ${String(info.place).padStart(2, "0")}/${ANIMAL_IDS.length}`;
  handText(ctx, no, 968, 172, 56, { align: "right" });
  photoBox(ctx, photos[0] ?? null, 110, 236, 860, 560, 46, 0.28);
  wobblyBox(ctx, 110, 236, 860, 560, 46);
  ctx.lineWidth = 6;
  ctx.stroke();
  handText(ctx, (vi ? `VÉ GẶP ${info.name}` : `MEET THE ${info.name}`).toLocaleUpperCase(info.locale), 116, 912, 94, { max: 590 });
  if (art.animal) standAnimal(ctx, art.animal, 850, 966, art.animal.photo ? (art.animal.id === "huou" ? 240 : 300) : 250, rock(t, 2));
  const cols: [string, string, number][] = [
    [vi ? "Ngày" : "Date", dayMonth(info.at), 116],
    [vi ? "Giờ gặp" : "Met at", clock(info.at), 440],
    [vi ? "Hạng vé" : "Class", "VIP", 800],
  ];
  for (const [label, value, x] of cols) {
    handText(ctx, label, x, 1066, 36);
    handText(ctx, value, x, 1132, 60);
  }
  ctx.fillStyle = "#000";
  const bars = [6, 8, 12, 6, 4, 14, 10, 8];
  for (let x = 116, i = 0; x < 960; i++) {
    const w = bars[i % bars.length]!;
    if (i % 2 === 0) ctx.fillRect(x, 1174, w, 84);
    x += w;
  }
}

function cover(ctx: CanvasRenderingContext2D, art: TemplateArt, info: TemplateInfo, photos: (Picture | null)[], t: number, person: Picture | null) {
  const vi = info.locale === "vi";
  ctx.fillStyle = "#2c3a22";
  ctx.fillRect(0, 0, TEMPLATE_W, TEMPLATE_H);
  const bandTop = 1064;
  const photo = photos[0] ?? null;
  if (photo) drawCover(ctx, photo, 0, 0, TEMPLATE_W, bandTop, 0.2);
  const shade = ctx.createLinearGradient(0, 0, 0, 460);
  shade.addColorStop(0, "rgba(20,30,14,.62)");
  shade.addColorStop(1, "rgba(20,30,14,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, TEMPLATE_W, 460);
  logoAt(ctx, art.logoWhite, 70, 44, 940);
  if (person) drawCover(ctx, person, 0, 0, TEMPLATE_W, bandTop, 0.2);
  ctx.fillStyle = WRAP_YELLOW;
  ctx.fillRect(0, bandTop, TEMPLATE_W, TEMPLATE_H - bandTop);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, bandTop, TEMPLATE_W, 6);
  const animalW = art.animal ? (art.animal.photo ? (art.animal.id === "huou" ? 250 : 330) : 250) : 0;
  const max = 960 - (animalW ? animalW - 20 : 0);
  handText(ctx, (vi ? `${info.name} MỞ HỘI` : `${info.name} IS IN`).toLocaleUpperCase(info.locale), 60, 1196, 104, { max });
  handText(ctx, vi ? "Độc quyền: vị khách đặc biệt lên tiếng" : "Exclusive: our special guest speaks", 60, 1268, 42, { max });
  if (art.animal) standAnimal(ctx, art.animal, 1052 - animalW / 2, 1336, animalW, rock(t, 2));
  ctx.save();
  ctx.translate(180, 960);
  ctx.rotate(((-4 + rock(t, 2)) * Math.PI) / 180);
  wobblyBox(ctx, -128, -66, 256, 132, 20);
  ctx.fillStyle = WRAP_YELLOW;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#000";
  ctx.stroke();
  handText(ctx, `${vi ? "Số" : "No."} ${String(info.place ?? 0).padStart(2, "0")}`, -102, -10, 40);
  handText(ctx, `${dayMonth(info.at)}.${info.at.getFullYear()}`, -102, 40, 40);
  ctx.restore();
}

/** One frame in 1080x1350 units. `t` in seconds loops every 6 s; 0 is the still. */
export function paintTemplate(
  ctx: CanvasRenderingContext2D,
  id: TemplateId,
  art: TemplateArt,
  info: TemplateInfo,
  photos: (Picture | null)[],
  t = 0,
  person: Picture | null = null
) {
  if (id === "booth") booth(ctx, art, info, photos, t);
  else if (id === "ticket") ticket(ctx, art, info, photos, t);
  else cover(ctx, art, info, photos, t, person);
}
