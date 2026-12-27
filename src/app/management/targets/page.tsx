import type { Metadata } from "next";
import { TargetsView } from "@/components/admin/targets-view";
import { DEFAULT_TIMEZONE, todayInTimezone } from "@/lib/date-filters";
import { requirePortal } from "@/lib/page-auth";

export const metadata: Metadata = { title: "Production Targets" };

export default async function TargetsPage() {
  await requirePortal("management");
  const today = todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);
  return <TargetsView initialMonth={today.slice(0, 7)} />;
}
