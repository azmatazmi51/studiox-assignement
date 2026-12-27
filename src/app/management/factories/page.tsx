import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import { FactoryComparison } from "@/components/factories/factory-comparison";
import { FactoryTable } from "@/components/factories/factory-table";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatTile } from "@/components/shared/stat-tile";
import { InvalidFilters, NoPeriodData } from "@/components/shared/states";
import { formatInteger } from "@/lib/format";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getFactoryComparison } from "@/services/dashboard.service";

export const metadata: Metadata = { title: "Factory Performance" };

export default async function FactoriesPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePortal("management");
  const params = await readReportParams(searchParams);
  if (!params.ok) return <InvalidFilters message={params.message} resetHref="/management/factories" />;
  const { period, thresholds, factories } = await getFactoryComparison(params.query);
  if (period.elapsedDays === 0) return <NoPeriodData label={period.label} />;

  const count = (status: string) => factories.filter((factory) => factory.status === status).length;
  const behind = factories.filter((factory) => factory.status === "warning" || factory.status === "critical");
  const shortfall = behind.reduce((sum, factory) => sum + factory.kpis.productionShortfall, 0);
  const { warning, critical } = thresholds.PRODUCTION_ACHIEVEMENT;

  return (
    <>
      <PageHeader
        title="Factory Performance"
        description={`Compare all ${factories.length} plants for ${period.label}`}
      >
        <ExportButton report="overview" />
      </PageHeader>
      <div className="space-y-4">
        <section aria-label="Factory status summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Healthy" value={count("healthy")} hint={`Achievement of ${warning}% or more`} />
          <StatTile
            label="Warning"
            value={count("warning")}
            hint={`Achievement from ${critical}% to ${warning}%`}
          />
          <StatTile label="Critical" value={count("critical")} hint={`Achievement below ${critical}%`} />
          <StatTile
            label="Units behind target"
            value={formatInteger(shortfall)}
            hint={`Across ${behind.length} underperforming ${behind.length === 1 ? "factory" : "factories"}`}
          />
        </section>
        <FactoryComparison factories={factories} thresholds={thresholds} />
        <FactoryTable factories={factories} isPartial={period.isPartial} />
      </div>
    </>
  );
}
