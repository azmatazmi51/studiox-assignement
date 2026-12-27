import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import { ThresholdsForm } from "@/components/settings/thresholds-form";
import { PageHeader } from "@/components/shared/page-header";
import { DEFAULT_TIMEZONE, formatRange } from "@/lib/date-filters";
import { getDataWindow } from "@/services/period.service";
import { getThresholds } from "@/services/settings.service";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePortal("management");
  const [thresholds, { coverage }] = await Promise.all([getThresholds(), getDataWindow()]);
  const interval = Number(process.env.ALERT_INTERVAL_MINUTES ?? 15);
  const facts = [
    { label: "Business timezone", value: process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE },
    { label: "Reporting week", value: "Monday to Sunday" },
    { label: "Data available", value: coverage ? formatRange(coverage) : "No records yet" },
    { label: "Automatic alert check", value: interval > 0 ? `Every ${interval} minutes` : "Off" },
  ];
  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Settings"
        description="Targets and limits used by every dashboard and by the alert engine"
      />
      <div className="space-y-4">
        <ThresholdsForm initial={thresholds} />
        <section className="rounded-lg border bg-card p-4">
          <h2 className="text-base font-medium">Reporting</h2>
          <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
