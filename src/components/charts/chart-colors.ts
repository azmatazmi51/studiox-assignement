import type { Bucket } from "@/types/reporting";

/* Plain values, importable from both server and client components. */

export const CHART_COLORS = {
  actual: "var(--chart-1)",
  planned: "var(--chart-2)",
  series: ["var(--chart-1)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"],
  grid: "var(--chart-grid)",
  axis: "var(--chart-axis)",
};

export const AXIS_TICK = { fontSize: 12, fill: CHART_COLORS.axis } as const;

/** Drops the year from month labels when every bucket is in the same year. */
export function axisLabel(buckets: Bucket[]) {
  const sameYear = new Set(buckets.map(({ start }) => start.slice(0, 4))).size === 1;
  return (label: string) =>
    sameYear && buckets.length > 1 ? label.replace(/^([A-Z][a-z]{2}) \d{4}$/, "$1") : label;
}
