import type { Metadata } from "next";
import { PilotAdmin } from "@/features/offday/admin/pilot-admin";

export const metadata: Metadata = {
  title: "Off Day Pilot 01",
  description: "Live view, A/B comparison, and CSV export for Off Day Pilot 01.",
};

export default function AdminPilotPage() {
  return <PilotAdmin />;
}
