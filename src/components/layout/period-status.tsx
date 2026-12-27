"use client";

import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { formatDay } from "@/lib/date-filters";

/** States which period is on screen and how much of it has data. */
export function PeriodStatus() {
  const { period } = useReportingPeriod();
  return (
    <div className="hidden flex-col leading-tight md:flex" aria-live="polite">
      <span className="text-sm font-medium">{period.label}</span>
      <span className="text-xs text-muted-foreground">
        {period.elapsedDays === 0
          ? "Not started yet"
          : period.isPartial
            ? `Data through ${formatDay(period.effectiveEnd)} · day ${period.elapsedDays} of ${period.totalDays}`
            : `Complete · ${period.totalDays} days`}
      </span>
    </div>
  );
}
