/**
 * Off Day enclosures decided 11/12, plus six easter-egg spots.
 * Printed NFC tags for an id that still names the same animal keep working.
 * `nai` opens the sika deer. `sutu` opens Mimi. Other retired ids do not alias.
 *
 * cell.x / cell.y: centre of the pin, in % of public/offday/map-v7.png.
 * Pins that moved onto a retired enclosure's cell are marked in the comment.
 */
import type { LocalizedText } from "@/types/domain";
import { FREE_GUIDE_PATHS } from "./guides-free";
import { STOCK_GUIDE_PATHS as STOCK_GUIDE_PATHS_MODULE } from "offday-stock-guides";

export interface OffdayAnimal {
  id: string;
  name: LocalizedText;
  short: LocalizedText;
  emoji: string;
  guidePaths: string[];
  cell: { x: number; y: number; w: number; h: number };
  fact: LocalizedText;
  /** Pin is not a real surveyed enclosure. Admin calibration can move it. */
  placeholder?: boolean;
}

export interface OffdayEgg {
  id: string;
  kind: "egg";
  name: LocalizedText;
  short: LocalizedText;
  emoji: string;
  fact: LocalizedText;
  cell: { x: number; y: number; w: number; h: number };
  /** Placed by eye on the line-art map. Not a surveyed point. */
  guessed: true;
}

export type OffdaySpot = OffdayAnimal | OffdayEgg;

export interface OffdayTitle {
  id: "fast" | "slow" | "all";
  name: LocalizedText;
  desc: LocalizedText;
}

export const FIRST_ANIMAL = "huou";
/** Licence-clear hint outlines still in the zoo list. The old in-house set left with the removed enclosures. */
export const FREE_GUIDE_IDS = [] as const;
export type FreeGuideId = (typeof FREE_GUIDE_IDS)[number];

export const STOCK_GUIDES_ENABLED = process.env.NEXT_PUBLIC_OFFDAY_STOCK_GUIDES === "1";

/** Enclosures whose old hint outlines came from the paid stock pack. */
export const STOCK_GUIDE_IDS = ["tegiac", "huou", "voi", "ngua", "hama"] as const;

/** Old NFC ids that still open the same kind of animal. */
export const ANIMAL_ALIASES: Record<string, string> = {
  nai: "huousao",
};

/** Old lion tag opens Mimi. She is an easter egg, not one of the 12. */
export const EGG_ALIASES: Record<string, string> = {
  sutu: "mimi",
};

function guidePathsFor(id: string): string[] {
  if (FREE_GUIDE_PATHS[id]) return FREE_GUIDE_PATHS[id];
  if (STOCK_GUIDES_ENABLED) return STOCK_GUIDE_PATHS_MODULE[id] ?? [];
  return [];
}

const ANIMALS_BASE: Omit<OffdayAnimal, "guidePaths">[] = [
  {
    id: "ngua",
    name: { en: "Zebra", vi: "Ngựa vằn" },
    short: { en: "Zebra", vi: "Ngựa vằn" },
    emoji: "🦓",
    cell: { x: 11.064, y: 78.963, w: 6.501, h: 10.276 },
    fact: { en: "Every zebra's stripes are unique, and the skin under the coat is black", vi: "Sọc mỗi con là duy nhất, dưới lớp lông là da màu đen" },
  },
  {
    id: "tegiac",
    name: { en: "Rhinoceros", vi: "Tê giác" },
    short: { en: "Rhino", vi: "Tê giác" },
    emoji: "🦏",
    cell: { x: 11.152, y: 62.742, w: 7.434, h: 11.751 },
    fact: { en: "Eats about 90 kg of grass a day and loves corn on the cob", vi: "Mỗi ngày ăn khoảng 90 kg cỏ, mê bắp trái" },
  },
  {
    id: "gaumeo",
    name: { en: "Red panda", vi: "Gấu mèo" },
    short: { en: "Red panda", vi: "Gấu mèo" },
    emoji: "🐼",
    cell: { x: 16.152, y: 27.512, w: 5.773, h: 9.124 },
    fact: { en: "A red panda is closer to a raccoon than to a giant panda", vi: "Gấu mèo gần với gấu mèo Mỹ hơn là gấu trúc" },
  },
  {
    id: "huousao",
    name: { en: "Sika deer", vi: "Hươu sao" },
    short: { en: "Sika deer", vi: "Hươu sao" },
    emoji: "🦌",
    cell: { x: 29.082, y: 16.889, w: 6.443, h: 10.184 },
    fact: { en: "Sika deer keep their spots as adults, unlike most other deer", vi: "Hươu sao lớn vẫn còn đốm, khác nhiều loài hươu khác" },
  },
  {
    id: "voi",
    name: { en: "Asian elephant", vi: "Voi châu Á" },
    short: { en: "Elephant", vi: "Voi" },
    emoji: "🐘",
    cell: { x: 47.187, y: 29.654, w: 7.434, h: 11.751 },
    fact: { en: "Old Chuông is over 67 and came from Cambodia when he was little", vi: "Cụ voi Chuông đã hơn 67 tuổi, về từ Campuchia khi còn nhỏ" },
  },
  {
    id: "huou",
    name: { en: "Giraffe", vi: "Hươu cao cổ" },
    short: { en: "Giraffe", vi: "Hươu cao cổ" },
    emoji: "🦒",
    cell: { x: 64.213, y: 26.843, w: 7.784, h: 12.304 },
    fact: { en: "Its spots are like fingerprints: no two giraffes match", vi: "Hoa văn đốm như vân tay, không con nào giống con nào" },
  },
  {
    id: "vooc",
    name: { en: "Silvered langur", vi: "Voọc bạc" },
    short: { en: "Langur", vi: "Voọc bạc" },
    emoji: "🐒",
    cell: { x: 49.577, y: 48.226, w: 5.16, h: 8.157 },
    fact: { en: "Babies are bright orange and turn silver-grey as they grow", vi: "Con non màu cam, lớn lên mới chuyển xám bạc" },
  },
  {
    id: "hama",
    name: { en: "Hippopotamus", vi: "Hà mã" },
    short: { en: "Hippo", vi: "Hà mã" },
    emoji: "🦛",
    cell: { x: 63.732, y: 41.429, w: 6.822, h: 10.783 },
    fact: { en: "Eats only grass, yet bites with about 800 kg/cm²", vi: "Ăn cỏ nhưng lực cắn khoảng 800 kg/cm²" },
  },
  {
    id: "capybara",
    name: { en: "Capybara", vi: "Capybara" },
    short: { en: "Capybara", vi: "Capybara" },
    emoji: "🦫",
    cell: { x: 10.977, y: 56.429, w: 6.56, h: 10.369 },
    fact: { en: "The largest rodent, and quite happy to share a bath", vi: "Loài gặm nhấm lớn nhất, rất chịu ngồi chung chỗ tắm" },
  },
  {
    id: "soc",
    name: { en: "North American squirrel", vi: "Sóc Bắc Mỹ" },
    short: { en: "Squirrel", vi: "Sóc Bắc Mỹ" },
    emoji: "🐿️",
    cell: { x: 12.172, y: 49.24, w: 6.443, h: 10.184 },
    fact: { en: "It buries nuts and then forgets a few, which plant new trees", vi: "Giấu hạt rồi quên bớt, nhờ đó cây mới mọc" },
  },
  {
    id: "meerkat",
    name: { en: "Meerkat", vi: "Cầy meerkat" },
    short: { en: "Meerkat", vi: "Cầy meerkat" },
    emoji: "🐾",
    cell: { x: 51.545, y: 54.24, w: 5.948, h: 9.401 },
    fact: { en: "One meerkat stands guard while the others eat", vi: "Một con đứng canh trong lúc cả nhóm ăn" },
  },
  {
    id: "casau",
    name: { en: "Crocodile", vi: "Cá sấu" },
    short: { en: "Crocodile", vi: "Cá sấu" },
    emoji: "🐊",
    cell: { x: 60.816, y: 58.433, w: 5.714, h: 9.032 },
    fact: { en: "A crocodile's bite is fierce, and the muscles that open the jaw are weak", vi: "Cá sấu cắn rất mạnh, nhưng cơ há miệng thì yếu" },
  },
];

/**
 * Easter eggs. Every pin is a guess on the line-art map, clear of the 12 enclosures.
 * - mimi: west lawn. The old lion pin is now the squirrel, so Mimi sits east of it.
 * - honghac: lower-right lake.
 * - vuonbuom: flower patch between the left exhibits and the centre.
 * - tuongech: east shore of that lake.
 * - tuongkhi: open path between the red panda and the elephant.
 * - tuonghuou: east of the live giraffe, toward the wheel. Not the giraffe enclosure.
 */
export const EGGS: OffdayEgg[] = [
  {
    id: "mimi",
    kind: "egg",
    name: { en: "Mimi the lion", vi: "Sư tử Mimi" },
    short: { en: "Mimi", vi: "Mimi" },
    emoji: "🦁",
    fact: { en: "Mimi was the zoo's lion. This spot is for her.", vi: "Mimi là sư tử của sở thú. Chỗ này dành cho Mimi." },
    cell: { x: 24, y: 42, w: 6, h: 8 },
    guessed: true,
  },
  {
    id: "honghac",
    kind: "egg",
    name: { en: "Flamingo garden", vi: "Vườn hồng hạc" },
    short: { en: "Flamingos", vi: "Hồng hạc" },
    emoji: "🦩",
    fact: { en: "Flamingos get their pink from the food they filter out of the water", vi: "Hồng hạc hồng vì thức ăn lọc từ dưới nước" },
    cell: { x: 80, y: 70, w: 6, h: 8 },
    guessed: true,
  },
  {
    id: "vuonbuom",
    kind: "egg",
    name: { en: "Butterfly garden", vi: "Vườn bướm" },
    short: { en: "Butterflies", vi: "Vườn bướm" },
    emoji: "🦋",
    fact: { en: "A butterfly tastes with its feet", vi: "Bướm nếm bằng chân" },
    cell: { x: 34, y: 66, w: 6, h: 8 },
    guessed: true,
  },
  {
    id: "tuongech",
    kind: "egg",
    name: { en: "Frog statue", vi: "Tượng ếch" },
    short: { en: "Frog", vi: "Tượng ếch" },
    emoji: "🐸",
    fact: { en: "A stone frog by the water. Look, don't climb.", vi: "Ếch đá bên hồ. Nhìn thôi, đừng trèo." },
    cell: { x: 73, y: 62, w: 6, h: 8 },
    guessed: true,
  },
  {
    id: "tuongkhi",
    kind: "egg",
    name: { en: "Monkey statue", vi: "Tượng khỉ" },
    short: { en: "Monkey", vi: "Tượng khỉ" },
    emoji: "🐵",
    fact: { en: "A monkey cast in stone, mid-swing", vi: "Khỉ đá, đang vung tay" },
    cell: { x: 36, y: 40, w: 6, h: 8 },
    guessed: true,
  },
  {
    id: "tuonghuou",
    kind: "egg",
    name: { en: "Giraffe statue", vi: "Tượng hươu cao cổ" },
    short: { en: "Giraffe statue", vi: "Tượng hươu" },
    emoji: "🦒",
    fact: { en: "A statue, not the giraffe next door", vi: "Đây là tượng, không phải chuồng hươu cao cổ" },
    cell: { x: 76, y: 36, w: 6, h: 8 },
    guessed: true,
  },
];

export const ANIMALS: OffdayAnimal[] = ANIMALS_BASE.map((a) => ({
  ...a,
  guidePaths: guidePathsFor(a.id),
}));

export const TITLES: {
  FAST_AVG_SEC: number;
  SLOW_AVG_SEC: number;
  FAST: OffdayTitle;
  SLOW: OffdayTitle;
  ALL: OffdayTitle;
} = {
  FAST_AVG_SEC: 25,
  SLOW_AVG_SEC: 50,
  FAST: {
    id: "fast",
    name: { en: "God of Speed", vi: "Vị thần tốc độ" },
    desc: { en: "Quick stops: under 25 seconds a photo on average", vi: "Nhanh, trung bình dưới 25 giây mỗi ảnh" },
  },
  SLOW: {
    id: "slow",
    name: { en: "Mom's Perfect Child", vi: "Đứa con của mẹ hoàn hảo" },
    desc: { en: "Took your time, 50 seconds or more a photo on average", vi: "Chậm rãi, trung bình từ 50 giây mỗi ảnh" },
  },
  ALL: {
    id: "all",
    name: { en: "God of Hard Work", vi: "Vị thần chăm chỉ" },
    desc: { en: "A photo at every one of the 12 enclosures", vi: "Có ảnh ở đủ 12 chuồng" },
  },
};

function cleanId(id: string | null | undefined): string {
  return id?.trim().toLowerCase() ?? "";
}

export function getAnimal(id: string | null | undefined): OffdayAnimal | undefined {
  const key = ANIMAL_ALIASES[cleanId(id)] ?? cleanId(id);
  return ANIMALS.find((a) => a.id === key);
}

export function getEgg(id: string | null | undefined): OffdayEgg | undefined {
  const key = EGG_ALIASES[cleanId(id)] ?? cleanId(id);
  return EGGS.find((egg) => egg.id === key);
}

export function getSpot(id: string | null | undefined): OffdaySpot | undefined {
  return getAnimal(id) ?? getEgg(id);
}

export function isEgg(spot: OffdaySpot): spot is OffdayEgg {
  return "kind" in spot && spot.kind === "egg";
}
