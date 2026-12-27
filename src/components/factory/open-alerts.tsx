"use client";

import { useState } from "react";
import { AlertActions } from "@/components/alerts/alert-actions";
import { EmptyState } from "@/components/shared/states";
import { AlertStatusBadge, SeverityBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { formatRange } from "@/lib/date-filters";
import type { AlertItem } from "@/types/alert";

const SHOWN = 5;

/** Open alerts of the plant, with what to do about them. */
export function OpenAlerts({ alerts }: { alerts: AlertItem[] }) {
  const [showAll, setShowAll] = useState(false);
  return (
    <section aria-label="Factory alerts" className="rounded-lg border bg-card">
      <div className="p-4">
        <h2 className="text-base font-medium">Open alerts</h2>
        <p className="text-sm text-muted-foreground">
          Alerts close by themselves once the figures recover. Management can also resolve them.
        </p>
      </div>
      {alerts.length === 0 ? (
        <EmptyState title="No open alerts">Every metric is within its limits.</EmptyState>
      ) : (
        <ul className="divide-y border-t">
          {(showAll ? alerts : alerts.slice(0, SHOWN)).map((alert) => (
            <li key={alert.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0 flex-1 basis-72">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {alert.title}
                  <SeverityBadge severity={alert.severity} />
                  {alert.status === "ACKNOWLEDGED" && <AlertStatusBadge status={alert.status} />}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatRange({ start: alert.periodStart, end: alert.periodEnd })}
                </p>
                <p className="mt-1.5 max-w-prose text-sm">{alert.description}</p>
                <p className="mt-1 max-w-prose text-sm text-muted-foreground">{alert.recommendation}</p>
              </div>
              <AlertActions alert={alert} />
            </li>
          ))}
        </ul>
      )}
      {alerts.length > SHOWN && (
        <div className="border-t p-2">
          <Button variant="ghost" className="w-full text-primary" onClick={() => setShowAll(!showAll)}>
            {showAll ? "Show fewer" : `Show all ${alerts.length} alerts`}
          </Button>
        </div>
      )}
    </section>
  );
}
