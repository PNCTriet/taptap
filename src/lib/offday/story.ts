/**
 * Midnight Zoo story beats for the Off Day dev build.
 * Copy is the EN/VI text from the "Sở thú nửa đêm" script.
 * Doodle art is wired only where an existing enclosure id matches.
 */
import type { LocalizedText } from "@/types/domain";

export const STORY_TOTAL = 12;
export const STORY_KEY = "taptap_offday_story_v1";

export type StoryId =
  | "outage"
  | "lost"
  | "help"
  | "guide"
  | "home"
  | "login"
  | "directions"
  | "arrived"
  | "m3"
  | "m6"
  | "m9"
  | "lights"
  | "thanks"
  | "badge";

export interface StoryFlags {
  intro: boolean;
  login: boolean;
  m3: boolean;
  m6: boolean;
  m9: boolean;
  finale: boolean;
}

export interface StoryPage {
  src: string;
  copy: LocalizedText;
  button: LocalizedText;
}

/** Portraits that match an enclosure already in the zoo list. */
export const DOODLE_SRC: Record<string, string> = {
  huou: "/offday/doodles/huou-cao-co.webp",
  voi: "/offday/doodles/voi.webp",
  tegiac: "/offday/doodles/te-giac.webp",
  ngua: "/offday/doodles/ngua-van.webp",
  dadieu: "/offday/doodles/da-dieu.webp",
  hama: "/offday/doodles/ha-ma.webp",
  vuontrang: "/offday/doodles/vuon-ma-trang.webp",
  gaumeo: "/offday/doodles/gau-meo.webp",
  nai: "/offday/doodles/huou.webp",
  linhduong: "/offday/doodles/linh-duong.webp",
  kyda: "/offday/doodles/ky-da.webp",
  nhim: "/offday/doodles/nhim.webp",
};

/** One line when that animal's drawing brings it home. Keyed by enclosure id. */
export const RETURN_LINES: Record<string, LocalizedText> = {
  huou: {
    en: 'A long neck pops out of the dark: "I see the way!"',
    vi: 'Cổ dài thò ra khỏi bóng tối: "Tôi thấy đường rồi!"',
  },
  voi: {
    en: "Thud, thud, thud. Elephant is home!",
    vi: "Bước chân thình thịch vang lên, Voi đã về!",
  },
  tegiac: {
    en: "Rhino bumps through the dark and heads home.",
    vi: "Tê giác húc tan bóng tối và về chuồng.",
  },
  ngua: {
    en: "Black and white stripes appear, one by one.",
    vi: "Sọc đen trắng hiện ra, từng vạch một.",
  },
  dadieu: {
    en: "Long legs sprint, and Ostrich is back!",
    vi: "Chân dài chạy một mạch, Đà điểu về tới nơi!",
  },
  hama: {
    en: "Splash! Hippo grins and slides back in.",
    vi: "Bùm! Hà mã nhoẻn miệng cười, về lại hồ.",
  },
  vuontrang: {
    en: "Gibbon swings home, hooting through the trees.",
    vi: "Vượn đu dây về, hú vang cả khu rừng.",
  },
  gaumeo: {
    en: "Red panda feels its way through the night, home at last.",
    vi: "Gấu mèo mò mẫm trong đêm, cuối cùng cũng tìm ra nhà.",
  },
  nai: {
    en: "Ears perked, Deer tiptoes home.",
    vi: "Đôi tai vểnh lên, Hươu nhẹ nhàng trở về.",
  },
  linhduong: {
    en: "Antelope zips through the dark, and it's home!",
    vi: "Linh dương phóng vèo qua bóng tối, về tới!",
  },
  kyda: {
    en: "Monitor lizard crawls slow and steady home.",
    vi: "Kỳ đà bò chậm rãi nhưng chắc chắn về chuồng.",
  },
  nhim: {
    en: "Porcupine fluffs up and waddles home.",
    vi: "Nhím xù lông, lạch bạch về nhà.",
  },
};

export const STORY_PAGES: Record<StoryId, StoryPage> = {
  outage: {
    src: "/offday/story/01-outage.webp",
    copy: {
      en: "Last night the zoo lost power. This morning, the cages are empty.",
      vi: "Đêm qua, cả sở thú mất điện. Sáng nay, các chuồng trống trơn.",
    },
    button: { en: "What happened?", vi: "Chuyện gì thế?" },
  },
  lost: {
    src: "/offday/story/02-lost.webp",
    copy: {
      en: "In the dark, 12 animals lost their shapes.",
      vi: "Trong bóng tối, 12 con thú lạc mất hình dáng của mình.",
    },
    button: { en: "Then what?", vi: "Rồi sao nữa?" },
  },
  help: {
    src: "/offday/story/03-help.webp",
    copy: {
      en: "Draw one, and it will find its way home.",
      vi: "Chỉ cần ai đó vẽ lại, chúng sẽ nhận ra đường về.",
    },
    button: { en: "I'll help!", vi: "Tôi giúp!" },
  },
  guide: {
    src: "/offday/story/04-guide.webp",
    copy: {
      en: "You have 60 seconds. Draw fast and cute!",
      vi: "Bạn có 60 giây. Vẽ thật nhanh, thật dễ thương nhé!",
    },
    button: { en: "Start drawing", vi: "Bắt đầu vẽ" },
  },
  home: {
    src: "/offday/story/05-home.webp",
    copy: {
      en: "Your drawing glows. [Name] is home!",
      vi: "Nét vẽ sáng lên, [Tên] đã về chuồng!",
    },
    button: { en: "Fun fact", vi: "Xem điều thú vị" },
  },
  login: {
    src: "/offday/story/06-login.webp",
    copy: {
      en: "Save your zoo to keep rescuing?",
      vi: "Lưu lại bộ sưu tập để cứu tiếp nhé?",
    },
    button: { en: "Log in", vi: "Đăng nhập" },
  },
  directions: {
    src: "/offday/story/07-directions.webp",
    copy: {
      en: "[N] cages still dark. Keep going!",
      vi: "Còn [N] chuồng đang tối. Đi tiếp nào!",
    },
    button: { en: "Take me there", vi: "Đưa tôi tới đó" },
  },
  arrived: {
    src: "/offday/story/08-arrived.webp",
    copy: { en: "Have you arrived?", vi: "Bạn đã tới nơi chưa?" },
    button: { en: "I'm here!", vi: "Tới rồi!" },
  },
  m3: {
    src: "/offday/story/09-milestone-3.webp",
    copy: {
      en: "3 are back. A few lights start to flicker.",
      vi: "3 con đã về. Vài ngọn đèn bắt đầu nhấp nháy.",
    },
    button: { en: "Keep going", vi: "Tiếp tục" },
  },
  m6: {
    src: "/offday/story/10-milestone-6.webp",
    copy: {
      en: "Half the zoo is lit! Hear the familiar noise?",
      vi: "Một nửa sở thú đã sáng! Nghe tiếng ồn quen thuộc chưa?",
    },
    button: { en: "More to go!", vi: "Còn nữa!" },
  },
  m9: {
    src: "/offday/story/11-milestone-9.webp",
    copy: {
      en: "Just 3 dark cages left. Almost there!",
      vi: "Chỉ còn 3 chuồng tối. Cố lên bạn ơi!",
    },
    button: { en: "Keep drawing", vi: "Vẽ tiếp" },
  },
  lights: {
    src: "/offday/story/12-lights.webp",
    copy: {
      en: "Click! The lights are on. All 12 are home.",
      vi: "Cạch! Đèn bật sáng. Cả 12 con đã về nhà.",
    },
    button: { en: "See collection", vi: "Xem bộ sưu tập" },
  },
  thanks: {
    src: "/offday/story/13-thanks.webp",
    copy: {
      en: "Thanks to you, the zoo is full of life again.",
      vi: "Nhờ bạn, sở thú lại đầy tiếng cười và tiếng thú.",
    },
    button: { en: "Next", vi: "Tiếp theo" },
  },
  badge: {
    src: "/offday/story/14-title.webp",
    copy: {
      en: "You are the Zoo Lightbringer!",
      vi: "Bạn chính là Người Thắp Sáng Sở Thú!",
    },
    button: { en: "Claim title", vi: "Nhận danh hiệu" },
  },
};

const INTRO: StoryId[] = ["outage", "lost", "help", "guide"];

export function nextIntro(id: StoryId): StoryId | null {
  const index = INTRO.indexOf(id);
  if (index < 0 || index >= INTRO.length - 1) return null;
  return INTRO[index + 1]!;
}

export function storyCopy(id: StoryId, cagesLeft: number, name?: LocalizedText): LocalizedText {
  if (id === "directions") {
    return {
      en: `${cagesLeft} cages still dark. Keep going!`,
      vi: `Còn ${cagesLeft} chuồng đang tối. Đi tiếp nào!`,
    };
  }
  if (id === "home" && name) {
    return {
      en: `Your drawing glows. ${name.en} is home!`,
      vi: `Nét vẽ sáng lên, ${name.vi} đã về chuồng!`,
    };
  }
  return STORY_PAGES[id].copy;
}

export function emptyStory(): StoryFlags {
  return { intro: false, login: false, m3: false, m6: false, m9: false, finale: false };
}

export function parseStory(raw: string | null | undefined): StoryFlags {
  if (!raw) return emptyStory();
  try {
    const value = JSON.parse(raw) as Partial<StoryFlags> | null;
    if (!value || typeof value !== "object") return emptyStory();
    const base = emptyStory();
    (Object.keys(base) as (keyof StoryFlags)[]).forEach((key) => {
      base[key] = Boolean(value[key]);
    });
    return base;
  } catch {
    return emptyStory();
  }
}

export function loadStory(): StoryFlags {
  if (typeof window === "undefined") return emptyStory();
  try {
    return parseStory(window.localStorage.getItem(STORY_KEY));
  } catch {
    return emptyStory();
  }
}

export function saveStory(flags: StoryFlags): void {
  try {
    window.localStorage.setItem(STORY_KEY, JSON.stringify(flags));
  } catch {
    /* progress stays in memory */
  }
}

export function shouldPlayIntro(state: { onboarded: boolean; order: string[] }, flags: StoryFlags): boolean {
  return !flags.intro && !state.onboarded && state.order.length === 0;
}

const MILESTONES: { id: "m3" | "m6" | "m9"; at: number }[] = [
  { id: "m3", at: 3 },
  { id: "m6", at: 6 },
  { id: "m9", at: 9 },
];

/** Next unseen beat when the visitor lands on the map, or null to show the map. */
export function storyOnMap(count: number, flags: StoryFlags): StoryId | null {
  for (const milestone of MILESTONES) {
    if (count >= milestone.at && !flags[milestone.id]) return milestone.id;
  }
  if (count >= STORY_TOTAL && !flags.finale) return "lights";
  return null;
}
