"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatInteger, formatPercent } from "@/lib/format";
import type { ProductPerformance } from "@/types/dashboard";
import { ChartCard } from "./chart-card";
import { AXIS_TICK, CHART_COLORS } from "./chart-colors";
import { ChartTooltip } from "./chart-tooltip";

export function ProductChart({
  products,
  className,
}: {
  products: ProductPerformance[];
  className?: string;
}) {
  return (
    <ChartCard
      className={className}
      title="Production by product"
      description="Planned and actual units, largest first"
      legend={[
        { label: "Planned", color: CHART_COLORS.planned },
        { label: "Actual", color: CHART_COLORS.actual },
      ]}
      table={{
        columns: ["Product", "SKU", "Planned", "Actual", "Achievement", "First-pass yield"],
        rows: products.map(({ name, sku, kpis }) => [
          name,
          sku,
          formatInteger(kpis.productionTarget),
          formatInteger(kpis.actualProduction),
          formatPercent(kpis.productionAchievement),
          formatPercent(kpis.firstPassYield),
        ]),
      }}
    >
      <div style={{ height: products.length * 40 + 28 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={products}
            layout="vertical"
            barGap={2}
            margin={{ top: 0, right: 16, bottom: 0, left: 0 }}
            accessibilityLayer
          >
            <XAxis
              type="number"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatCompact}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={170}
              interval={0}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const product = payload?.[0]?.payload as ProductPerformance | undefined;
                if (!active || !product) return null;
                return (
                  <ChartTooltip
                    title={product.name}
                    rows={[
                      {
                        label: "Planned",
                        value: formatInteger(product.kpis.productionTarget),
                        color: CHART_COLORS.planned,
                      },
                      {
                        label: "Actual",
                        value: formatInteger(product.kpis.actualProduction),
                        color: CHART_COLORS.actual,
                      },
                      { label: "Achievement", value: formatPercent(product.kpis.productionAchievement) },
                      { label: "First-pass yield", value: formatPercent(product.kpis.firstPassYield) },
                    ]}
                  />
                );
              }}
            />
            <Bar
              dataKey="kpis.productionTarget"
              fill={CHART_COLORS.planned}
              maxBarSize={11}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            />
            <Bar
              dataKey="kpis.actualProduction"
              fill={CHART_COLORS.actual}
              maxBarSize={11}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
