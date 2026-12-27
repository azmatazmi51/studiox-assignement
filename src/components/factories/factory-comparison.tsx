"use client";

import { useState } from "react";
import { FactoryMetricChart } from "@/components/charts/factory-metric-chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { METRICS } from "@/lib/metrics";
import type { FactoryPerformance } from "@/types/dashboard";
import { METRIC_TYPES, type MetricType, type Thresholds } from "@/types/metrics";

const ITEMS = METRIC_TYPES.map((value) => ({ value, label: METRICS[value].label }));

/** Factory ranking with a selectable metric. */
export function FactoryComparison({
  factories,
  thresholds,
}: {
  factories: FactoryPerformance[];
  thresholds: Thresholds;
}) {
  const [metric, setMetric] = useState<MetricType>("PRODUCTION_ACHIEVEMENT");
  return (
    <FactoryMetricChart
      title="Factory comparison"
      factories={factories}
      metric={metric}
      threshold={thresholds[metric]}
      actions={
        <Select items={ITEMS} value={metric} onValueChange={(value) => value && setMetric(value)}>
          <SelectTrigger size="sm" aria-label="Metric">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false} className="w-auto">
            {ITEMS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    />
  );
}
