"use client";

import { SelectControl } from "@/components/shared/field";
import { useFactory } from "@/hooks/use-factory";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { useApp } from "./app-context";

/** Names the plant on screen; users with several plants can change it. */
export function FactorySwitcher() {
  const { user } = useApp();
  const factory = useFactory();
  const { setFilter } = useReportingPeriod();
  if (user.factories.length < 2) {
    return <span className="text-sm font-medium">{factory.name}</span>;
  }
  return (
    <div className="w-64 max-w-full">
      <SelectControl
        aria-label="Factory"
        options={user.factories.map(({ code, name }) => ({ value: code, label: name }))}
        value={factory.code}
        onChange={(code) => setFilter("factoryId", code)}
      />
    </div>
  );
}
