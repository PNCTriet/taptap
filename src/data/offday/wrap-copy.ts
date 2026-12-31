/** Short lines for the wrap and the photo templates. `\n` is a line break. Neutral about who is in the photo. */
import type { LocalizedText } from "@/types/domain";

const LINES: Record<string, LocalizedText> = {
  voi: { vi: "Gặp cụ voi,\nchụp vội kiểu ảnh", en: "Met the elephant,\ngot the shot" },
  huou: { vi: "Hữu duyên gặp\nhươu cao cổ", en: "Fate has\na long neck" },
  hama: { vi: "Hà mã,\nmiệng to", en: "Hippo.\nBig mouth." },
  ngua: { vi: "Đen trắng\nnhưng không nhạt", en: "Black and white,\nnever boring" },
  tegiac: { vi: "Tê giác một sừng,\nảnh thì cả rổ", en: "One horn,\nmany photos" },
  gaumeo: { vi: "Gấu mèo nhìn mình,\nmình nhìn gấu mèo", en: "The red panda\nstared back" },
  huousao: { vi: "Hươu sao\nđốm nào cũng xinh", en: "Every spot\nis cute" },
  vooc: { vi: "Voọc bạc\ntóc bạc phơ", en: "Silver hair,\nborn with it" },
  capybara: { vi: "Chill như\ncapybara", en: "Chill like\na capybara" },
  soc: { vi: "Sóc giấu hạt,\nmình giấu ảnh dìm", en: "It hides nuts,\nI hide bad photos" },
  meerkat: { vi: "Cầy meerkat\nđứng canh ống kính", en: "Meerkat\non camera duty" },
  casau: { vi: "Cá sấu cười,\nmình cười theo", en: "The croc smiled,\nso did I" },
  mimi: { vi: "Ghé thăm\nsư tử Mimi", en: "A visit to\nMimi the lion" },
  honghac: { vi: "Hồng hạc\nhồng hết phần", en: "Pinker than\neveryone" },
  vuonbuom: { vi: "Lạc vào\nvườn bướm", en: "Lost in the\nbutterflies" },
  tuongech: { vi: "Tìm ra\ntượng ếch", en: "Found\nthe stone frog" },
  tuongkhi: { vi: "Tìm ra\ntượng khỉ", en: "Found\nthe monkey statue" },
  tuonghuou: { vi: "Tìm ra\ntượng hươu", en: "Found the\ngiraffe statue" },
};

export function wrapLine(id: string): LocalizedText {
  return LINES[id] ?? { vi: "Dừng lại\nchụp một kiểu", en: "Stopped\nfor a photo" };
}
