import type { Metadata, Viewport } from "next";
import "@fontsource/quicksand/600.css";
import "@fontsource/quicksand/700.css";
import { PilotTracker } from "@/components/offday/pilot-tracker";
import { VariantBaseProvider } from "@/lib/variant-base";
import "../(offday)/offday.css";
import "../(offday)/offday-ink.css";

export const metadata: Metadata = {
  title: "Off Day · op1",
  description: "Off Day, version 1 (Đức).",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function Op1Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="od">
      <VariantBaseProvider base="/op1">
        <PilotTracker />
        {children}
      </VariantBaseProvider>
    </div>
  );
}
