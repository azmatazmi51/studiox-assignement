import type { Metadata } from "next";
import { ProductChart } from "@/components/charts/product-chart";
import { ProductionChart } from "@/components/charts/production-chart";
import { OpenAlerts } from "@/components/factory/open-alerts";
import { PendingSubmissions } from "@/components/factory/pending-submissions";
import { PageHeader } from "@/components/shared/page-header";
import { StatTile } from "@/components/shared/stat-tile";
import { HealthBadge } from "@/components/shared/status-badge";
import { formatDay } from "@/lib/date-filters";
import { requireFactory } from "@/lib/factory-page";
import { formatInteger, formatPercent } from "@/lib/format";
import type { SearchParams } from "@/lib/page-params";
import { getFactoryDashboard } from "@/services/factory-portal.service";

export const metadata: Metadata = { title: "Factory dashboard" };

export default async function FactoryDashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const { user, factory } = await requireFactory((await searchParams).factoryId, "/factory/dashboard");
  const data = await getFactoryDashboard(factory);
  const { today, kpis, metricStatus, period, fullPeriodTarget } = data;
  const hasProduction = today?.products.some(({ shifts }) => shifts.length > 0) ?? false;
  const pending = today?.items.filter(({ done }) => !done).length ?? 0;
  const overdue = data.overdue.reduce((sum, { items }) => sum + items.length, 0);

  return (
    <>
      <PageHeader title={factory.name} description={formatDay(data.day, "EEEE, d MMMM yyyy")} />
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="Today's production"
            value={hasProduction ? formatInteger(today!.produced) : "Not reported"}
            hint={hasProduction ? "Units reported so far" : "No production submitted yet"}
          />
          <StatTile
            label="Today's target"
            value={formatInteger(today?.target ?? 0)}
            hint="Set by management"
          />
          <StatTile
            label={`Production in ${period.label}`}
            value={formatInteger(kpis.actualProduction)}
            hint={`${formatPercent(kpis.productionAchievement)} of the target for reported shifts`}
          />
          <StatTile
            label={`Target for ${period.label}`}
            value={formatInteger(fullPeriodTarget)}
            hint={`${formatInteger(kpis.productionTarget)} for the shifts reported so far`}
          />
          <StatTile
            label="Equipment utilization"
            value={formatPercent(kpis.equipmentUtilization)}
            hint={<HealthBadge status={metricStatus.EQUIPMENT_UTILIZATION} />}
          />
          <StatTile
            label="First-pass yield"
            value={formatPercent(kpis.firstPassYield)}
            hint={<HealthBadge status={metricStatus.FIRST_PASS_YIELD} />}
          />
          <StatTile
            label="Pending submissions"
            value={pending + overdue}
            hint={overdue > 0 ? `${overdue} from earlier days` : "For today"}
          />
          <StatTile
            label="Open alerts"
            value={data.alerts.length}
            hint={data.alerts.length > 0 ? "Details below" : "Every metric is within its limits"}
          />
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <PendingSubmissions data={data} role={user.role} />
          <ProductionChart
            className="min-w-0 xl:col-span-2"
            points={data.trend.points}
            granularity={data.trend.granularity}
            isPartial={period.isPartial}
          />
        </div>
        <OpenAlerts alerts={data.alerts} />
        <ProductChart products={data.products} />
      </div>
    </>
  );
}
