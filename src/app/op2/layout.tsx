import type { Metadata, Viewport } from "next";
import "@fontsource/quicksand/600.css";
import "@fontsource/quicksand/700.css";
import { PilotTracker } from "@/components/offday/pilot-tracker";
import { VariantBaseProvider } from "@/lib/variant-base";
import "@/variants/op2/styles/offday.css";

export const metadata: Metadata = {
  title: "Off Day · op2",
  description: "Off Day, version 2 (Đông): Nhi's photo filters.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function Op2Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="od">
      <VariantBaseProvider base="/op2">
        <PilotTracker />
        {children}
      </VariantBaseProvider>
    </div>
  );
}
