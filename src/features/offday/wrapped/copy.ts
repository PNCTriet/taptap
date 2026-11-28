import type { WrappedTitle } from "@/features/offday/wrapped/tour";

export type WrappedLocale = "en" | "vi";

export function wrappedCopy(locale: WrappedLocale) {
  const vi = locale === "vi";
  return {
    distanceTitle: vi ? "Quãng đường" : "Distance",
    distanceSub: vi ? "Hành trình check-in kiểu Strava" : "A Strava-style check-in",
    distance: vi ? "Quãng đường" : "Distance",
    steps: vi ? "Bước chân" : "Steps",
    enclosures: vi ? "Chuồng" : "Enclosures",
    stepsUnit: vi ? "bước" : "steps",
    replay: vi ? "Phát lại" : "Replay",
    seeDrawings: vi ? "Xem bộ sưu tập tranh" : "See the drawings",
    collectionTitle: vi ? "Bộ sưu tập" : "Collection",
    collectionSub: vi ? "Từng nét vẽ của bạn" : "Every line you drew",
    skip: vi ? "Bỏ qua" : "Skip",
    notDrawn: vi ? "Chưa kịp vẽ" : "Not drawn in time",
    claimTitle: vi ? "Nhận danh hiệu" : "Claim a title",
    saveMedia: vi ? "Tải ảnh / video" : "Save image / video",
    alsoEarned: vi ? "Còn đạt thêm" : "Also earned",
    exportTitle: vi ? "Xem trước & tải" : "Preview and save",
    exportSub: vi
      ? "Chọn bố cục và loại file, xem trước rồi tải về"
      : "Choose a layout and a file, preview it, then save",
    layoutGrid: vi ? "Lưới" : "Grid",
    layoutMap: vi ? "Trên map" : "On the map",
    mediaImage: vi ? "Ảnh" : "Image",
    mediaVideo: "Video",
    download: vi ? "Tải về" : "Download",
    share: vi ? "Chia sẻ" : "Share",
    back: vi ? "Về bản đồ" : "Back to the map",
    preparing: vi ? "Đang tạo xem trước…" : "Preparing the preview…",
    previewGrid: vi ? "Xem trước: lưới tranh" : "Preview: drawing grid",
    previewMap: vi ? "Xem trước: bản đồ" : "Preview: on the map",
    previewVideo: vi ? "Xem trước video · chạm để phát" : "Video preview · tap to play",
    previewError: vi ? "Không tạo được bản xem trước" : "Could not build the preview",
    videoTitle: vi ? "Đang tạo video…" : "Making the video…",
    videoPrep: vi ? "Chuẩn bị khung hình" : "Preparing frames",
    shareFail: vi ? "Chia sẻ thất bại" : "Could not share. The file was saved instead.",
    noVideo: vi
      ? "Trình duyệt này không ghi được video. Hãy tải ảnh."
      : "This browser can't record video. Save the image instead.",
    emptyDrawings: vi ? "Chưa có tranh" : "No drawings yet",
    experience: "Summit Your Drawing",
    venueLine: vi ? "Thảo Cầm Viên · Wrapped" : "Saigon Zoo · Wrapped",
    credit: vi
      ? "© OpenStreetMap contributors · lối đi tham khảo"
      : "© OpenStreetMap contributors · paths for reference",
    statDistance: vi ? "QUÃNG ĐƯỜNG" : "DISTANCE",
    statSteps: vi ? "BƯỚC CHÂN" : "STEPS",
    statPens: vi ? "CHUỒNG" : "ENCLOSURES",
    language: vi ? "Ngôn ngữ" : "Language",
  };
}

const TITLE_BREAKS: Record<string, string> = {
  "Vị thần tốc độ": "Vị thần\ntốc độ",
  "Đứa con của mẹ hoàn hảo": "Đứa con\ncủa mẹ\nhoàn hảo",
  "Vị thần chăm chỉ": "Vị thần\nchăm chỉ",
  "Nhà thám hiểm TCV": "Nhà thám hiểm\nTCV",
  "God of Speed": "God of\nSpeed",
  "Mom's Perfect Child": "Mom's\nPerfect\nChild",
  "God of Hard Work": "God of\nHard Work",
  "Zoo explorer": "Zoo\nexplorer",
};

export function titleLines(title: WrappedTitle, locale: WrappedLocale): string {
  const name = title.name[locale];
  return TITLE_BREAKS[name] ?? name;
}

export function recordingLabel(locale: WrappedLocale, percent: number, map: boolean): string {
  if (locale === "vi") {
    return `Đang ghi ${percent}% · ${map ? "bản đồ" : "lưới tranh"}`;
  }
  return `Recording ${percent}% · ${map ? "the map" : "the grid"}`;
}
