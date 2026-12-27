import { OperationalBadge } from "@/components/shared/status-badge";
import { formatDay } from "@/lib/date-filters";
import { formatInteger } from "@/lib/format";
import type { FactorySummary } from "@/types/factory";

export function FactoryInfo({ factory }: { factory: FactorySummary }) {
  const facts = [
    { label: "Factory ID", value: factory.code },
    { label: "Manager", value: factory.managerName },
    { label: "Monthly capacity", value: `${formatInteger(factory.monthlyCapacity)} units` },
    { label: "Production lines", value: factory.productionLines },
    { label: "Active machines", value: factory.activeMachines },
    { label: "Commissioned", value: formatDay(factory.commissionedOn, "MMM yyyy") },
    { label: "Operational status", value: <OperationalBadge status={factory.operationalStatus} /> },
  ];
  return (
    <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border bg-card p-4 sm:grid-cols-4 2xl:grid-cols-7">
      {facts.map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 truncate text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
