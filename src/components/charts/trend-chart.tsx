"use client";

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompact, formatValue, type ValueUnit } from "@/lib/format";
import type { TrendPoint } from "@/types/dashboard";
import type { Kpis } from "@/types/metrics";
import { AXIS_TICK, CHART_COLORS, axisLabel } from "./chart-colors";
import { ChartTooltip } from "./chart-tooltip";

export interface TrendSeriesDefinition {
  key: keyof Kpis;
  label: string;
  color: string;
}

/**
 * Rates live in a narrow band, so their axis is zoomed to the data and target, on round
 * multiples of five. Volumes always start at zero.
 */
function rateScale(
  points: TrendPoint[],
  series: TrendSeriesDefinition[],
  target: number | undefined,
  unit: ValueUnit,
) {
  const values = points
    .flatMap((point) => series.map(({ key }) => point.kpis[key]))
    .concat(target ?? null)
    .filter((value) => value !== null);
  if (values.length === 0) return undefined;
  const max = Math.max(...values);
  const bottom = Math.max(0, Math.floor((Math.min(...values) - 3) / 5) * 5);
  const padded = Math.ceil((max + 1) / 5) * 5;
  const top = unit === "percent" && max <= 100 ? Math.min(100, padded) : padded;
  const step = Math.max(5, Math.ceil((top - bottom) / 25) * 5);
  const ticks = [];
  for (let value = bottom; value <= top; value += step) ticks.push(value);
  return { domain: [bottom, top] as [number, number], ticks };
}

/** Line chart over time. One unit and one axis per chart. */
export function TrendChart({
  points,
  series,
  unit,
  target,
  height = 280,
  fill = false,
}: {
  points: TrendPoint[];
  series: TrendSeriesDefinition[];
  unit: ValueUnit;
  target?: { value: number; label: string };
  height?: number;
  /** Adds a light wash below a single series. */
  fill?: boolean;
}) {
  const scale = unit === "units" ? undefined : rateScale(points, series, target?.value, unit);
  const tick = (value: number) =>
    unit === "percent"
      ? `${Math.round(value)}%`
      : unit === "days"
        ? String(Math.round(value))
        : formatCompact(value);
  // Dots only where a line alone would be invisible or hard to read.
  const showDots = points.length <= 14;

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 16, right: 12, bottom: 0, left: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART_COLORS.grid }}
            tickMargin={8}
            minTickGap={16}
            padding={{ left: 12, right: 12 }}
            tickFormatter={axisLabel(points)}
          />
          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={48}
            tickFormatter={tick}
            domain={scale?.domain ?? [0, "auto"]}
            ticks={scale?.ticks}
          />
          <Tooltip
            cursor={{ stroke: CHART_COLORS.axis, strokeWidth: 1 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as TrendPoint | undefined;
              if (!active || !point) return null;
              return (
                <ChartTooltip
                  title={point.label}
                  rows={[
                    ...series.map(({ key, label, color }) => ({
                      label,
                      color,
                      value: formatValue(point.kpis[key], unit),
                    })),
                    ...(target ? [{ label: target.label, value: formatValue(target.value, unit) }] : []),
                  ]}
                />
              );
            }}
          />
          {fill && (
            <Area
              dataKey={`kpis.${series[0].key}`}
              stroke="none"
              fill={series[0].color}
              fillOpacity={0.1}
              isAnimationActive={false}
              activeDot={false}
            />
          )}
          {target && (
            <ReferenceLine
              y={target.value}
              stroke={CHART_COLORS.axis}
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
          )}
          {series.map(({ key, label, color }) => (
            <Line
              key={key}
              name={label}
              dataKey={`kpis.${key}`}
              stroke={color}
              strokeWidth={2}
              strokeLinecap="round"
              dot={showDots ? { r: 4, fill: color, stroke: "var(--card)", strokeWidth: 2 } : false}
              activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
              isAnimationActive={false}
              connectNulls={false}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
