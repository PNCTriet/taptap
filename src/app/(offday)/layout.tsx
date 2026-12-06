import type { Metadata, Viewport } from "next";
import "@fontsource/quicksand/600.css";
import "@fontsource/quicksand/700.css";
import "./offday.css";

export const metadata: Metadata = {
  title: "Off Day · Submit Your Drawing",
  description: "Tap the NFC tag at each Saigon Zoo enclosure, draw the animal in 60 seconds, and collect them all.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function OffDayLayout({ children }: { children: React.ReactNode }) {
  return <div className="od">{children}</div>;
}
