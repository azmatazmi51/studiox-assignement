"use client";

import { formatValue, type ValueUnit } from "@/lib/format";
import type { TrendPoint } from "@/types/dashboard";
import { ChartCard } from "./chart-card";
import { TrendChart, type TrendSeriesDefinition } from "./trend-chart";

/** A trend chart inside its card, with the table view derived from the same series. */
export function TrendCard({
  title,
  description,
  points,
  series,
  unit,
  target,
  height,
  className,
}: {
  title: string;
  description?: string;
  points: TrendPoint[];
  series: TrendSeriesDefinition[];
  unit: ValueUnit;
  target?: { value: number; label: string };
  height?: number;
  className?: string;
}) {
  return (
    <ChartCard
      title={title}
      description={
        [description, target && `${target.label} ${formatValue(target.value, unit)} (dashed)`]
          .filter(Boolean)
          .join(" · ") || undefined
      }
      className={className}
      legend={
        series.length > 1 ? series.map(({ label, color }) => ({ label, color, line: true })) : undefined
      }
      table={{
        columns: ["Period", ...series.map(({ label }) => label)],
        rows: points.map((point) => [
          point.label,
          ...series.map(({ key }) => formatValue(point.kpis[key], unit)),
        ]),
      }}
    >
      <TrendChart
        points={points}
        series={series}
        unit={unit}
        target={target}
        height={height}
        fill={series.length === 1}
      />
    </ChartCard>
  );
}
