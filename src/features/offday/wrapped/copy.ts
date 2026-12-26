export type WrappedLocale = "en" | "vi";

export function wrappedCopy(locale: WrappedLocale) {
  const vi = locale === "vi";
  return {
    opening: vi ? "Đang mở ngày của bạn…" : "Opening your day…",
    journeyTitle: vi ? "Hành trình của bạn" : "Your journey",
    walked: vi ? "Đã đi" : "Walked",
    time: vi ? "Thời gian" : "Time",
    enclosures: vi ? "Chuồng" : "Enclosures",
    collectionTitle1: vi ? "Bộ sưu tập" : "Your collection",
    collectionTitle2: vi ? "các chuồng bạn đã vẽ" : "of the enclosures you drew",
    youAre: vi ? "Bạn là:" : "You are:",
    namePlaceholder: vi ? "Tên của bạn" : "Your name",
    nameLabel: vi ? "Tên của bạn" : "Your name",
    next: vi ? "Tiếp tục" : "Continue",
    replay: vi ? "Về bản đồ" : "Back to the map",
    download: vi ? "Tải xuống" : "Download",
    profile: vi ? "Về trang cá nhân" : "Back to profile",
    previous: vi ? "Trước" : "Previous",
    following: vi ? "Sau" : "Next",
    emptyDrawings: vi ? "Chưa có tranh" : "No drawings yet",
    dlTitle: vi ? "Định dạng tải xuống" : "Download as",
    dlVideo: "Video.mp4",
    dlPhoto: vi ? "Ảnh.jpeg" : "Photo.jpeg",
    close: vi ? "Đóng" : "Close",
    videoTitle: vi ? "Đang tạo video…" : "Making the video…",
    imageTitle: vi ? "Đang tạo ảnh…" : "Making the image…",
    shareTitle: "Off Day",
    noVideo: vi
      ? "Trình duyệt này không ghi được video. Hãy tải ảnh."
      : "This browser can't record video. Save the image instead.",
    exportError: vi ? "Không tạo được file. Vui lòng thử lại." : "Could not make the file. Please try again.",
  };
}

