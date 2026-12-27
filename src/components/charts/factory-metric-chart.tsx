"use client";

import { useRouter } from "next/navigation";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { HEALTH } from "@/components/shared/status-badge";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { METRICS } from "@/lib/metrics";
import { formatInteger, formatValue } from "@/lib/format";
import type { FactoryPerformance } from "@/types/dashboard";
import type { HealthStatus, Kpis, MetricThreshold, MetricType } from "@/types/metrics";
import { ChartCard } from "./chart-card";
import { AXIS_TICK, CHART_COLORS } from "./chart-colors";
import { ChartTooltip } from "./chart-tooltip";

const KPI_KEY: Record<MetricType, keyof Kpis> = {
  PRODUCTION_ACHIEVEMENT: "productionAchievement",
  EQUIPMENT_UTILIZATION: "equipmentUtilization",
  ON_TIME_DELIVERY: "onTimeDelivery",
  FIRST_PASS_YIELD: "firstPassYield",
  INVENTORY_DAYS: "inventoryDays",
};

const shortName = (name: string) => name.replace(/ (Electronics|Manufacturing) Plant$/, "");

interface Row {
  code: string;
  name: string;
  fullName: string;
  value: number | null;
  status: HealthStatus;
  factory: FactoryPerformance;
}

/** One metric across all factories, coloured by status. Click a bar to open the factory. */
export function FactoryMetricChart({
  factories,
  metric,
  threshold,
  title,
  actions,
  className,
}: {
  factories: FactoryPerformance[];
  metric: MetricType;
  threshold: MetricThreshold;
  title?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const { withPeriod } = useReportingPeriod();
  const { label, unit, higherIsBetter } = METRICS[metric];
  const rows: Row[] = factories
    .map((factory) => ({
      code: factory.code,
      name: shortName(factory.name),
      fullName: factory.name,
      value: factory.kpis[KPI_KEY[metric]],
      status: factory.metricStatus[metric],
      factory,
    }))
    // Best performers first.
    .sort((a, b) =>
      higherIsBetter ? (b.value ?? -1) - (a.value ?? -1) : (a.value ?? Infinity) - (b.value ?? Infinity),
    );
  const sign = higherIsBetter ? "≥" : "≤";
  const beyond = higherIsBetter ? "<" : ">";
  const suffix = unit === "percent" ? "%" : " days";

  return (
    <ChartCard
      className={className}
      title={title ?? `${label} by factory`}
      description="Select a bar to open the factory"
      actions={actions}
      legend={[
        { label: `Healthy ${sign} ${threshold.warning}${suffix}`, color: HEALTH.healthy.color },
        { label: "Warning", color: HEALTH.warning.color },
        { label: `Critical ${beyond} ${threshold.critical}${suffix}`, color: HEALTH.critical.color },
      ]}
      table={{
        columns: ["Factory", label, "Status"],
        rows: rows.map((row) => [row.fullName, formatValue(row.value, unit), HEALTH[row.status].label]),
      }}
    >
      <div style={{ height: Math.max(140, rows.length * 29 + 28) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 18, right: 0, bottom: 0, left: 0 }}
            accessibilityLayer
          >
            <XAxis type="number" hide domain={[0, (max: number) => Math.max(max, threshold.target)]} />
            <YAxis
              type="category"
              dataKey="name"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={84}
              interval={0}
            />
            {/* Values sit in their own column so the target line never crosses them. */}
            <YAxis
              yAxisId="value"
              orientation="right"
              type="category"
              dataKey="code"
              tick={{ fontSize: 12, fill: "var(--foreground)" }}
              tickFormatter={(code: string) => {
                const value = rows.find((row) => row.code === code)?.value ?? null;
                return value === null ? "—" : `${value.toFixed(1)}${unit === "percent" ? "%" : ""}`;
              }}
              tickLine={false}
              axisLine={false}
              width={56}
              interval={0}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as Row | undefined;
                if (!active || !row) return null;
                const { kpis } = row.factory;
                return (
                  <ChartTooltip
                    title={row.fullName}
                    rows={[
                      { label, value: formatValue(row.value, unit), color: HEALTH[row.status].color },
                      { label: "Status", value: HEALTH[row.status].label },
                      ...(metric === "PRODUCTION_ACHIEVEMENT"
                        ? [
                            { label: "Target", value: formatInteger(kpis.productionTarget) },
                            { label: "Actual", value: formatInteger(kpis.actualProduction) },
                            { label: "Shortfall", value: formatInteger(kpis.productionShortfall) },
                          ]
                        : [{ label: "Target", value: formatValue(threshold.target, unit) }]),
                    ]}
                  />
                );
              }}
            />
            <Bar
              dataKey="value"
              maxBarSize={16}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
              className="cursor-pointer"
              onClick={(_, index) => router.push(withPeriod(`/management/factories/${rows[index].code}`))}
            >
              {rows.map((row) => (
                <Cell key={row.code} fill={HEALTH[row.status].color} />
              ))}
            </Bar>
            <ReferenceLine
              x={threshold.target}
              stroke={CHART_COLORS.axis}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{
                value: `Target ${threshold.target}${unit === "percent" ? "%" : ""}`,
                position: "top",
                fontSize: 11,
                fill: CHART_COLORS.axis,
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
