import { z } from "zod";
import { METRICS } from "@/lib/metrics";
import { METRIC_TYPES, type MetricType } from "@/types/metrics";

const threshold = (metric: MetricType) => {
  const { unit, higherIsBetter } = METRICS[metric];
  const max = unit === "percent" ? 100 : 365;
  const value = z
    .number({ error: "Enter a number." })
    .min(0, "Must be 0 or more.")
    .max(max, `Must be ${max} or less.`);
  return z
    .object({ target: value, warning: value, critical: value })
    .superRefine(({ target, warning, critical }, ctx) => {
      const ordered = higherIsBetter
        ? target >= warning && warning > critical
        : target <= warning && warning < critical;
      if (!ordered) {
        ctx.addIssue({
          code: "custom",
          path: ["warning"],
          message: higherIsBetter
            ? "Order must be: target ≥ warning > critical."
            : "Order must be: target ≤ warning < critical.",
        });
      }
    });
};

export const thresholdsSchema = z.object(
  Object.fromEntries(METRIC_TYPES.map((metric) => [metric, threshold(metric)])) as Record<
    MetricType,
    ReturnType<typeof threshold>
  >,
);
