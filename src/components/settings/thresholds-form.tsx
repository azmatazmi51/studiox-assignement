"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { DEFAULT_THRESHOLDS, METRICS } from "@/lib/metrics";
import { thresholdsSchema } from "@/lib/validations/settings";
import type { EvaluationResult } from "@/types/alert";
import { METRIC_TYPES, type MetricThreshold, type MetricType, type Thresholds } from "@/types/metrics";

type Field = keyof MetricThreshold;
type Draft = Record<MetricType, Record<Field, string>>;

const FIELDS: { key: Field; label: string }[] = [
  { key: "target", label: "Target" },
  { key: "warning", label: "Healthy limit" },
  { key: "critical", label: "Critical limit" },
];

const toDraft = (thresholds: Thresholds): Draft =>
  Object.fromEntries(
    METRIC_TYPES.map((metric) => [
      metric,
      Object.fromEntries(FIELDS.map(({ key }) => [key, String(thresholds[metric][key])])),
    ]),
  ) as Draft;

const fromDraft = (draft: Draft) =>
  Object.fromEntries(
    METRIC_TYPES.map((metric) => [
      metric,
      Object.fromEntries(
        // Number("") is 0, so an empty field must be rejected explicitly.
        FIELDS.map(({ key }) => [key, draft[metric][key].trim() === "" ? NaN : Number(draft[metric][key])]),
      ),
    ]),
  );

export function ThresholdsForm({ initial }: { initial: Thresholds }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(() => toDraft(initial));

  const result = thresholdsSchema.safeParse(fromDraft(draft));
  const errors = new Map(
    result.success ? [] : result.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
  );
  const isDirty = JSON.stringify(draft) !== JSON.stringify(toDraft(saved));

  const save = useMutation({
    mutationFn: (thresholds: Thresholds) =>
      api<{ thresholds: Thresholds; evaluation: EvaluationResult }>("settings/thresholds", {
        method: "PUT",
        body: thresholds,
      }),
    onSuccess: ({ thresholds, evaluation }) => {
      setSaved(thresholds);
      setDraft(toDraft(thresholds));
      toast.success(
        `Limits saved. ${evaluation.created} new and ${evaluation.autoResolved} auto-resolved alerts for the current week and month.`,
      );
      router.refresh();
      return queryClient.invalidateQueries();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <form
      noValidate
      className="rounded-lg border bg-card"
      onSubmit={(event) => {
        event.preventDefault();
        if (result.success) save.mutate(result.data);
      }}
    >
      <div className="p-4">
        <h2 className="text-base font-medium">Targets and alert limits</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          A metric is healthy up to its healthy limit, in warning between the two limits, and critical beyond
          the critical limit.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-160 text-sm">
          <thead className="border-y bg-muted/60 text-left">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">
                Metric
              </th>
              {FIELDS.map(({ key, label }) => (
                <th key={key} scope="col" className="w-40 px-2 py-2 font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {METRIC_TYPES.map((metric) => {
              const { label, unit, higherIsBetter } = METRICS[metric];
              const error = errors.get(metric);
              return (
                <tr key={metric}>
                  <th scope="row" className="px-4 py-3 text-left font-normal">
                    <span className="font-medium">{label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {unit === "percent" ? "Percent" : "Days"}, {higherIsBetter ? "higher" : "lower"} is
                      better
                    </span>
                    {error && (
                      <span
                        id={`${metric}-error`}
                        role="alert"
                        className="mt-1 block text-xs text-critical-ink"
                      >
                        {error}
                      </span>
                    )}
                  </th>
                  {FIELDS.map(({ key, label: fieldLabel }) => (
                    <td key={key} className="px-2 py-3">
                      <Input
                        type="number"
                        step="0.5"
                        inputMode="decimal"
                        value={draft[metric][key]}
                        aria-label={`${label}: ${fieldLabel}`}
                        aria-invalid={error !== undefined}
                        aria-describedby={error ? `${metric}-error` : undefined}
                        onChange={(event) =>
                          setDraft({ ...draft, [metric]: { ...draft[metric], [key]: event.target.value } })
                        }
                        className="w-28"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
        <p className="text-xs text-muted-foreground">
          Saving re-checks the current week and month. Alerts from earlier periods keep the limits they were
          raised with.
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={save.isPending}
            onClick={() => setDraft(toDraft(DEFAULT_THRESHOLDS))}
          >
            Use defaults
          </Button>
          <Button type="submit" disabled={!isDirty || !result.success || save.isPending}>
            {save.isPending ? "Saving…" : "Save limits"}
          </Button>
        </div>
      </div>
    </form>
  );
}
