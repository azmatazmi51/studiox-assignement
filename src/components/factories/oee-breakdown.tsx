import { formatPercent } from "@/lib/format";
import type { Kpis } from "@/types/metrics";

const FACTORS: { key: "availability" | "performance" | "quality"; label: string; hint: string }[] = [
  { key: "availability", label: "Availability", hint: "Operating time ÷ available time" },
  { key: "performance", label: "Performance", hint: "Ideal run time ÷ operating time" },
  { key: "quality", label: "Quality", hint: "Good units ÷ total units" },
];

/** OEE and the three factors it is the product of. */
export function OeeBreakdown({ kpis }: { kpis: Kpis }) {
  return (
    <section
      aria-label="Overall equipment effectiveness"
      className="flex flex-col rounded-lg border bg-card p-4"
    >
      <h2 className="text-base font-medium">Overall equipment effectiveness</h2>
      <p className="text-sm text-muted-foreground">Availability × performance × quality</p>
      <p className="mt-4 text-4xl font-semibold tracking-tight">{formatPercent(kpis.oee)}</p>
      <dl className="mt-5 flex flex-1 flex-col justify-around gap-4">
        {FACTORS.map(({ key, label, hint }) => {
          const value = kpis[key];
          return (
            <div key={key}>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-sm">{label}</dt>
                <dd className="font-medium tabular-nums">{formatPercent(value)}</dd>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-chart-1"
                  style={{ width: `${Math.min(100, value ?? 0)}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
