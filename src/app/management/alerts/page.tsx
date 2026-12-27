import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import { AlertsView } from "@/components/alerts/alerts-view";
import { InvalidFilters } from "@/components/shared/states";
import { readReportParams, type SearchParams } from "@/lib/page-params";

export const metadata: Metadata = { title: "Alerts & Notifications" };

export default async function AlertsPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePortal("management");
  const params = await readReportParams(searchParams);
  if (!params.ok) return <InvalidFilters message={params.message} resetHref="/management/alerts" />;
  return <AlertsView />;
}
