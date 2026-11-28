import type { Metadata } from "next";
import { OffdayMapAdmin } from "@/features/offday/admin/map-admin";

export const metadata: Metadata = {
  title: "Off Day map — Summit Your Drawing",
  description: "Calibrate Thảo Cầm Viên and pin each enclosure for Off Day.",
};

export default function AdminOffdayMapPage() {
  return <OffdayMapAdmin />;
}
