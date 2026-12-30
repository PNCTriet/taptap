import type { Metadata, Viewport } from "next";
import "@fontsource/quicksand/600.css";
import "@fontsource/quicksand/700.css";
import { PilotTracker } from "@/components/offday/pilot-tracker";
import "./offday.css";
import "./offday-ink.css";

export const metadata: Metadata = {
  title: "Off Day",
  description: "Tap the NFC tag at each enclosure, take a photo, and collect them all.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function OffDayLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="od">
      <PilotTracker />
      {children}
    </div>
  );
}
