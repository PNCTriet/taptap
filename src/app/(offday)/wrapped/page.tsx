import type { Metadata } from "next";
import { WrappedApp } from "@/features/offday/wrapped/wrapped-app";

export const metadata: Metadata = {
  title: "Off Day — Summit Your Drawing",
  description: "Replay the zoo route, the drawings, and a title from the day.",
};

export default function WrappedPage() {
  return <WrappedApp />;
}
