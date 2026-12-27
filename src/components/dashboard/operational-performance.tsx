import { CHART_COLORS } from "@/components/charts/chart-colors";
import { TrendCard } from "@/components/charts/trend-card";
import type { TrendPoint } from "@/types/dashboard";
import type { Kpis, MetricType, Thresholds } from "@/types/metrics";
import { METRICS } from "@/lib/metrics";

const PANELS: { metric: MetricType; key: keyof Kpis }[] = [
  { metric: "EQUIPMENT_UTILIZATION", key: "equipmentUtilization" },
  { metric: "ON_TIME_DELIVERY", key: "onTimeDelivery" },
  { metric: "FIRST_PASS_YIELD", key: "firstPassYield" },
  { metric: "INVENTORY_DAYS", key: "inventoryDays" },
];

/** The four operational objectives as small multiples, each on its own scale. */
export function OperationalPerformance({
  points,
  thresholds,
}: {
  points: TrendPoint[];
  thresholds: Thresholds;
}) {
  return (
    <section aria-label="Operational performance" className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
      {PANELS.map(({ metric, key }) => (
        <TrendCard
          key={metric}
          title={METRICS[metric].label}
          points={points}
          unit={METRICS[metric].unit}
          series={[{ key, label: METRICS[metric].label, color: CHART_COLORS.series[0] }]}
          target={{ value: thresholds[metric].target, label: "Target" }}
          height={190}
        />
      ))}
    </section>
  );
}
