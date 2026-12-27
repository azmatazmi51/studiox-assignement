"use client";

import { LinkButton } from "@/components/shared/link-button";
import { useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { SeverityBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useAlerts, useMarkAllRead, useSetAlertRead } from "@/hooks/use-alerts";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { formatRange } from "@/lib/date-filters";

/** Unread open alerts for the selected reporting period. */
export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const { query, period, withPeriod } = useReportingPeriod();
  const { data, isError } = useAlerts(query, { status: "OPEN", isRead: "false", pageSize: 5 });
  const markAllRead = useMarkAllRead(query);
  const setRead = useSetAlertRead();
  const unread = data?.summary.unread ?? 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            className="relative"
            aria-label={`Notifications, ${unread} unread`}
          />
        }
      >
        <Bell />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-critical px-1 text-[0.6875rem] font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <div>
            <PopoverTitle>Unread alerts</PopoverTitle>
            <p className="text-xs text-muted-foreground">{period.label}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={unread === 0 || markAllRead.isPending}
            onClick={() => markAllRead.mutate(undefined)}
          >
            Mark all read
          </Button>
        </div>
        {isError ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">Alerts could not be loaded.</p>
        ) : data?.items.length ? (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {data.items.map((alert) => (
              <li key={alert.id}>
                <Link
                  href={withPeriod(`/management/alerts/${alert.id}`)}
                  onClick={() => {
                    setRead.mutate({ id: alert.id, isRead: true });
                    setOpen(false);
                  }}
                  className="block px-4 py-3 outline-none hover:bg-muted focus-visible:bg-muted"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{alert.title}</span>
                    <SeverityBadge severity={alert.severity} />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {alert.factoryName} · {formatRange({ start: alert.periodStart, end: alert.periodEnd })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {data ? "No unread alerts in this period." : "Loading alerts…"}
          </p>
        )}
        <div className="border-t p-2">
          <LinkButton
            variant="ghost"
            className="w-full text-primary"
            href={withPeriod("/management/alerts")}
            onClick={() => setOpen(false)}
          >
            View all alerts
          </LinkButton>
        </div>
      </PopoverContent>
    </Popover>
  );
}
