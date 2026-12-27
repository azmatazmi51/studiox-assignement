"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ErrorState } from "@/components/shared/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useApp } from "@/components/layout/app-context";
import { api } from "@/lib/api-client";
import { buildBuckets, todayInTimezone } from "@/lib/date-filters";
import { formatInteger, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TrendSeries } from "@/types/dashboard";
import { GRANULARITIES, type Granularity, type ReportingPeriod } from "@/types/reporting";
import { ChartCard } from "./chart-card";
import { CHART_COLORS } from "./chart-colors";
import { TrendChart } from "./trend-chart";

const LABELS: Record<Granularity, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

const FINER: Record<Granularity, Granularity> = {
  daily: "daily",
  weekly: "daily",
  monthly: "weekly",
  yearly: "monthly",
};

/** Output over time. Changing the aggregation re-queries the API. */
export function ProductionTrendCard({
  period,
  initial,
  factoryId,
  productId,
  className,
}: {
  period: ReportingPeriod;
  initial: TrendSeries;
  factoryId?: string;
  productId?: string;
  className?: string;
}) {
  const { timeZone } = useApp();
  const [granularity, setGranularity] = useState<Granularity>(
    // One step finer than the planned-vs-actual bars, so the two charts complement each other.
    FINER[initial.granularity],
  );
  const query = {
    period: period.type,
    startDate: period.start,
    endDate: period.end,
    factoryId,
    productId,
    granularity,
  };
  const { data, isPlaceholderData, isError, error, refetch } = useQuery({
    queryKey: ["production-trends", query],
    queryFn: ({ signal }) => api<TrendSeries>("dashboard/production-trends", { query, signal }),
    initialData: granularity === initial.granularity ? initial : undefined,
    placeholderData: keepPreviousData,
  });
  const points = data?.points ?? [];
  const isRunning = granularity === "daily" && period.effectiveEnd === todayInTimezone(timeZone);
  const range = { start: period.start, end: period.effectiveEnd };

  return (
    <ChartCard
      className={className}
      title="Production trend"
      description={`Units produced, ${LABELS[granularity].toLowerCase()}${isRunning ? ". Today is still being reported." : ""}`}
      legend={[
        { label: "Planned", color: CHART_COLORS.planned, line: true },
        { label: "Actual", color: CHART_COLORS.actual, line: true },
      ]}
      table={{
        columns: ["Period", "Planned", "Actual", "Achievement"],
        rows: points.map(({ label, kpis }) => [
          label,
          formatInteger(kpis.productionTarget),
          formatInteger(kpis.actualProduction),
          formatPercent(kpis.productionAchievement),
        ]),
      }}
      actions={
        <div role="group" aria-label="Aggregation" className="flex rounded-md bg-muted p-0.5">
          {GRANULARITIES.map((option) => {
            // A trend needs at least two points.
            const isTooCoarse = option !== initial.granularity && buildBuckets(range, option).length < 2;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={granularity === option}
                disabled={isTooCoarse}
                title={isTooCoarse ? `Choose a longer period to see a ${option} trend` : undefined}
                onClick={() => setGranularity(option)}
                className={cn(
                  "h-6 rounded px-2 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
                  granularity === option && "bg-card font-medium text-foreground shadow-sm",
                )}
              >
                {LABELS[option]}
              </button>
            );
          })}
        </div>
      }
    >
      {isError ? (
        <ErrorState message={error.message} onRetry={() => refetch()} />
      ) : data ? (
        <div className={cn("transition-opacity", isPlaceholderData && "opacity-50")}>
          <TrendChart
            points={points}
            unit="units"
            series={[
              { key: "productionTarget", label: "Planned", color: CHART_COLORS.planned },
              { key: "actualProduction", label: "Actual", color: CHART_COLORS.actual },
            ]}
          />
        </div>
      ) : (
        <Skeleton className="h-70" />
      )}
    </ChartCard>
  );
}
