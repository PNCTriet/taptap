/**
 * Off Day (TAPTAP) — Saigon Zoo enclosures used by the v5 drawing flow.
 * Facts (VI) are copied from Thư's demo-v5 brief; EN is our translation.
 * Local seed only: no DB reads, so previews work without migrations.
 *
 * Hint outlines: only the 4 icons that were drawn in-house (capybara, meerkat,
 * cong, vuon) ship in public/offday/guides. The other 11 demo icons come from a
 * paid stock pack without a public licence, so those animals have no hint yet.
 */
import type { LocalizedText } from "@/types/domain";

export type OffDayMotion = "bob" | "sway" | "bounce";

export interface OffDayAnimal {
  id: string;
  name: LocalizedText;
  short: LocalizedText;
  fact: LocalizedText;
  guide?: string;
  motion: OffDayMotion;
  /** Lion: memorial result screen for Mimi (black ground, white strokes, falling flowers). */
  memorial?: boolean;
}

const t = (en: string, vi: string): LocalizedText => ({ en, vi });

export const OFFDAY_ANIMALS: OffDayAnimal[] = [
  { id: "capybara", name: t("Capybara", "Capybara"), short: t("Capybara", "Capybara"), motion: "bob", guide: "/offday/guides/capybara.svg",
    fact: t("A one-month party for Anh, Yêu and Em, three newborn capybaras, on the morning of 15/11/2026", "Tiệc đầy tháng Anh, Yêu, Em, 3 bé capy mới sinh, sáng 15/11/2026") },
  { id: "tegiac", name: t("Rhinoceros", "Tê giác"), short: t("Rhino", "Tê giác"), motion: "sway",
    fact: t("Eats about 90 kg of grass a day and loves corn on the cob", "Mỗi ngày ăn khoảng 90 kg cỏ, mê bắp trái") },
  { id: "sutu", name: t("Lion", "Sư tử"), short: t("Lion", "Sư tử"), motion: "bounce", memorial: true,
    fact: t("Mimi passed away on the afternoon of 21/10/2026, aged 18, of multiple organ failure from old age. She was the last lion at Saigon Zoo", "Mimi mất chiều 21/10/2026, thọ 18 tuổi, suy đa cơ quan vì tuổi già, là sư tử cuối cùng ở TCV") },
  { id: "huou", name: t("Giraffe", "Hươu cao cổ"), short: t("Giraffe", "Hươu cao cổ"), motion: "sway",
    fact: t("Its spots are like fingerprints: no two giraffes match", "Hoa văn đốm như vân tay, không con nào giống con nào") },
  { id: "voi", name: t("Asian elephant", "Voi châu Á"), short: t("Elephant", "Voi"), motion: "bob",
    fact: t("Old Chuông is over 67 and came from Cambodia when he was little", "Cụ voi Chuông đã hơn 67 tuổi, về từ Campuchia khi còn nhỏ") },
  { id: "ho", name: t("Tiger", "Hổ"), short: t("Tiger", "Hổ"), motion: "bounce",
    fact: t("Bengal tiger Nhất looks tough but is a prankster: on night tours he pulls up the potted plants", "Hổ Bengal Nhất trông ngầu nhưng nghịch, đêm có tour hay bứt cây kiểng") },
  { id: "gau", name: t("Asian black bear", "Gấu ngựa"), short: t("Bear", "Gấu"), motion: "bob",
    fact: t("On Valentine's Day 2025 the zoo celebrated 30 years of Misa and Misi sharing an enclosure (since 1995). Both are over 30 and have no cubs", "Valentine 14/2/2025, TCV kỷ niệm 30 năm Misa và Misi về chung chuồng (từ 1995); hơn 30 tuổi, chưa có con") },
  { id: "honghac", name: t("Flamingo", "Hồng hạc"), short: t("Flamingo", "Hồng hạc"), motion: "sway",
    fact: t("Parents feed chicks bright red \"crop milk\" that is easy to mistake for blood", "Bố mẹ nuôi con bằng \"sữa diều\" màu đỏ tươi, dễ tưởng là máu") },
  { id: "vuon", name: t("Yellow-cheeked gibbon", "Vượn má vàng"), short: t("Gibbon", "Vượn"), motion: "bounce", guide: "/offday/guides/vuon.svg",
    fact: t("Scared of water and can't swim, so they have never left their island", "Sợ nước, không biết bơi, chưa bao giờ rời đảo") },
  { id: "dadieu", name: t("Ostrich", "Đà điểu"), short: t("Ostrich", "Đà điểu"), motion: "bob",
    fact: t("The only bird with just two toes", "Loài chim duy nhất có 2 ngón chân") },
  { id: "casau", name: t("Crocodile", "Cá sấu"), short: t("Crocodile", "Cá sấu"), motion: "sway",
    fact: t("Swallows stones to help digest food and stay balanced underwater", "Nuốt sỏi để tiêu hóa và giữ thăng bằng khi lặn") },
  { id: "hama", name: t("Hippopotamus", "Hà mã"), short: t("Hippo", "Hà mã"), motion: "bob",
    fact: t("Eats only grass, yet bites with about 800 kg/cm²", "Ăn cỏ nhưng lực cắn khoảng 800 kg/cm²") },
  { id: "meerkat", name: t("Meerkat", "Meerkat"), short: t("Meerkat", "Meerkat"), motion: "bounce", guide: "/offday/guides/meerkat.svg",
    fact: t("They take turns on guard and call an alarm at any strange movement", "Thay phiên nhau đứng gác, thấy chuyển động lạ là kêu báo động") },
  { id: "ngua", name: t("Zebra", "Ngựa vằn"), short: t("Zebra", "Ngựa vằn"), motion: "sway",
    fact: t("Every zebra's stripes are unique, and the skin under the coat is black", "Sọc mỗi con là duy nhất, dưới lớp lông là da màu đen") },
  { id: "cong", name: t("Peafowl", "Công"), short: t("Peafowl", "Công"), motion: "sway", guide: "/offday/guides/cong.svg",
    fact: t("Has 11 different calls. Here they roam half-free, so you'll spot them easily", "Có 11 kiểu tiếng kêu; ở TCV được thả bán tự nhiên nên dễ bắt gặp") },
];

export const OFFDAY_FIRST_ANIMAL = "capybara";
export const OFFDAY_DRAW_SECONDS = 60;

export function findOffDayAnimal(id: string | null | undefined): OffDayAnimal | undefined {
  if (!id) return undefined;
  const key = id.trim().toLowerCase();
  return OFFDAY_ANIMALS.find((a) => a.id === key);
}
