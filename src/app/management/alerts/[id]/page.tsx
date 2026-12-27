import { LinkButton } from "@/components/shared/link-button";
import { requirePortal } from "@/lib/page-auth";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight } from "lucide-react";
import { AlertActions } from "@/components/alerts/alert-actions";
import { PageHeader } from "@/components/shared/page-header";
import { AlertStatusBadge, SeverityBadge } from "@/components/shared/status-badge";
import { toSearchParams } from "@/lib/api-client";
import { DEFAULT_TIMEZONE, formatDay, formatRange } from "@/lib/date-filters";
import { NotFoundError } from "@/lib/errors";
import { formatInteger, formatTimestamp, formatValue } from "@/lib/format";
import { ALERT_INFO } from "@/lib/metrics";
import { getAlert } from "@/services/alert.service";

export const metadata: Metadata = { title: "Alert details" };

export default async function AlertPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePortal("management");
  const { id } = await params;
  const alert = await getAlert(id).catch((error: unknown) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  const { unit, label } = ALERT_INFO[alert.metricType];
  const timeZone = process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE;
  // Links open the period the alert is about, not whichever one is selected now.
  const scope = toSearchParams({
    period: alert.periodType.toLowerCase(),
    startDate: alert.periodStart,
    endDate: alert.periodEnd,
  });
  const isPartial = alert.evaluatedThrough < alert.periodEnd;

  const figures =
    alert.targetQuantity !== null
      ? [
          { label: "Achievement", value: `${alert.metricValue.toFixed(2)}%` },
          { label: isPartial ? "Target to date" : "Target", value: formatInteger(alert.targetQuantity) },
          { label: "Actual", value: formatInteger(alert.actualQuantity) },
          { label: "Shortfall", value: formatInteger(alert.shortfallQuantity) },
        ]
      : [
          { label, value: formatValue(alert.metricValue, unit) },
          { label: "Limit breached", value: formatValue(alert.thresholdValue, unit) },
        ];

  const details = [
    { label: "Factory", value: `${alert.factoryName}, ${alert.factoryLocation}` },
    { label: "Reporting period", value: formatRange({ start: alert.periodStart, end: alert.periodEnd }) },
    { label: "Data through", value: formatDay(alert.evaluatedThrough) },
    ...(alert.fullPeriodTarget !== null && isPartial
      ? [{ label: "Full-period target", value: `${formatInteger(alert.fullPeriodTarget)} units` }]
      : []),
    { label: "Limit breached", value: formatValue(alert.thresholdValue, unit) },
    { label: "Read", value: alert.isRead ? "Yes" : "No" },
  ];

  const history = [
    { label: "Raised by the alert engine", at: alert.createdAt },
    ...(alert.acknowledgedAt
      ? [{ label: `Acknowledged by ${alert.acknowledgedBy ?? "a former user"}`, at: alert.acknowledgedAt }]
      : []),
    ...(alert.resolvedAt
      ? [
          {
            label: alert.resolvedBy
              ? `Resolved by ${alert.resolvedBy}`
              : "Resolved automatically, metric recovered",
            at: alert.resolvedAt,
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1 text-sm text-muted-foreground">
        <Link
          href={`/management/alerts?${scope}`}
          className="rounded outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Alerts
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <span aria-current="page">{alert.factoryCode}</span>
      </nav>
      <PageHeader
        title={alert.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {alert.factoryName}
            <SeverityBadge severity={alert.severity} />
            <AlertStatusBadge status={alert.status} />
          </span>
        }
      >
        <AlertActions alert={alert} size="default" />
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <dl className="grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 sm:grid-cols-4">
            {figures.map((figure) => (
              <div key={figure.label}>
                <dt className="text-sm text-muted-foreground">{figure.label}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight">{figure.value}</dd>
              </div>
            ))}
          </dl>
          <section className="rounded-lg border bg-card p-4">
            <h2 className="font-medium">What happened</h2>
            <p className="mt-1.5 max-w-prose text-sm">{alert.description}</p>
            <h2 className="mt-5 font-medium">Recommended action</h2>
            <p className="mt-1.5 max-w-prose text-sm">{alert.recommendation}</p>
            <LinkButton
              variant="outline"
              className="mt-5"
              href={`/management/factories/${alert.factoryCode}?${scope}`}
            >
              Open factory for this period <ArrowRight />
            </LinkButton>
          </section>
        </div>
        <div className="space-y-4">
          <section className="rounded-lg border bg-card p-4">
            <h2 className="font-medium">Details</h2>
            <dl className="mt-3 space-y-3 text-sm">
              {details.map((detail) => (
                <div key={detail.label}>
                  <dt className="text-xs text-muted-foreground">{detail.label}</dt>
                  <dd>{detail.value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-lg border bg-card p-4">
            <h2 className="font-medium">History</h2>
            <ol className="mt-3 space-y-3 text-sm">
              {history.map((event) => (
                <li key={event.label}>
                  {event.label}
                  <time dateTime={event.at} className="block text-xs text-muted-foreground">
                    {formatTimestamp(event.at, timeZone)}
                  </time>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
