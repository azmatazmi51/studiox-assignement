"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatInteger, formatPercent } from "@/lib/format";
import type { TrendPoint } from "@/types/dashboard";
import { ChartCard } from "./chart-card";
import { AXIS_TICK, CHART_COLORS, axisLabel } from "./chart-colors";
import { ChartTooltip } from "./chart-tooltip";

const GRANULARITY_LABEL = { daily: "day", weekly: "week", monthly: "month", yearly: "year" } as const;

/** Planned against actual output, one pair of bars per bucket. */
export function ProductionChart({
  points,
  granularity,
  isPartial,
  className,
}: {
  points: TrendPoint[];
  granularity: keyof typeof GRANULARITY_LABEL;
  isPartial: boolean;
  className?: string;
}) {
  return (
    <ChartCard
      className={className}
      title="Planned vs actual production"
      description={`Units per ${GRANULARITY_LABEL[granularity]}${isPartial ? ", to date" : ""}`}
      legend={[
        { label: "Planned", color: CHART_COLORS.planned },
        { label: "Actual", color: CHART_COLORS.actual },
      ]}
      table={{
        columns: ["Period", "Planned", "Actual", "Achievement", "Shortfall"],
        rows: points.map(({ label, kpis }) => [
          label,
          formatInteger(kpis.productionTarget),
          formatInteger(kpis.actualProduction),
          formatPercent(kpis.productionAchievement),
          formatInteger(kpis.productionShortfall),
        ]),
      }}
    >
      <div className="min-h-80 flex-1 [&>div]:min-h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={points}
            barGap={2}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            accessibilityLayer
          >
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis
              dataKey="label"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: CHART_COLORS.grid }}
              tickMargin={8}
              minTickGap={8}
              tickFormatter={axisLabel(points)}
            />
            <YAxis
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={formatCompact}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as TrendPoint | undefined;
                if (!active || !point) return null;
                return (
                  <ChartTooltip
                    title={point.label}
                    rows={[
                      {
                        label: "Planned",
                        value: formatInteger(point.kpis.productionTarget),
                        color: CHART_COLORS.planned,
                      },
                      {
                        label: "Actual",
                        value: formatInteger(point.kpis.actualProduction),
                        color: CHART_COLORS.actual,
                      },
                      { label: "Achievement", value: formatPercent(point.kpis.productionAchievement) },
                    ]}
                  />
                );
              }}
            />
            <Bar
              name="Planned"
              dataKey="kpis.productionTarget"
              fill={CHART_COLORS.planned}
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
            <Bar
              name="Actual"
              dataKey="kpis.actualProduction"
              fill={CHART_COLORS.actual}
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
