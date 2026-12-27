"use client";

import Link from "next/link";
import { AlertStatusBadge, SeverityBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSetAlertRead } from "@/hooks/use-alerts";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { formatRange } from "@/lib/date-filters";
import { formatValue } from "@/lib/format";
import { ALERT_INFO } from "@/lib/metrics";
import { cn } from "@/lib/utils";
import type { AlertItem } from "@/types/alert";
import { AlertActions } from "./alert-actions";

export function AlertsTable({ alerts, showFactory = true }: { alerts: AlertItem[]; showFactory?: boolean }) {
  const { withPeriod } = useReportingPeriod();
  const setRead = useSetAlertRead();

  return (
    <Table>
      <TableHeader>
        <TableRow className="bg-muted/60 hover:bg-muted/60">
          <TableHead className="pl-4">Alert</TableHead>
          {showFactory && <TableHead>Factory</TableHead>}
          <TableHead>Severity</TableHead>
          <TableHead className="text-right">Value</TableHead>
          <TableHead className="text-right">Limit</TableHead>
          <TableHead>Period</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="pr-4 text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {alerts.map((alert) => {
          const { unit } = ALERT_INFO[alert.metricType];
          const isUnread = !alert.isRead;
          return (
            <TableRow key={alert.id}>
              <TableCell className="pl-4">
                <span className="flex items-center gap-2">
                  <span
                    className={cn("size-2 shrink-0 rounded-full", isUnread ? "bg-primary" : "bg-transparent")}
                    role={isUnread ? "img" : undefined}
                    aria-label={isUnread ? "Unread" : undefined}
                  />
                  <Link
                    href={withPeriod(`/management/alerts/${alert.id}`)}
                    onClick={() => isUnread && setRead.mutate({ id: alert.id, isRead: true })}
                    className={cn(
                      "rounded outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring",
                      isUnread && "font-medium",
                    )}
                  >
                    {alert.title}
                  </Link>
                </span>
              </TableCell>
              {showFactory && <TableCell>{alert.factoryName}</TableCell>}
              <TableCell>
                <SeverityBadge severity={alert.severity} />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatValue(alert.metricValue, unit)}
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {formatValue(alert.thresholdValue, unit)}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatRange({ start: alert.periodStart, end: alert.periodEnd })}
              </TableCell>
              <TableCell>
                <AlertStatusBadge status={alert.status} />
              </TableCell>
              <TableCell className="pr-4">
                <AlertActions alert={alert} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
