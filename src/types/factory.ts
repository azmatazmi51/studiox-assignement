import type { FactoryPerformance, KpiCardData, ProductPerformance, TrendSeries } from "./dashboard";
import type { Thresholds } from "./metrics";
import type { ReportingPeriod } from "./reporting";

export type OperationalStatus = "OPERATIONAL" | "PARTIAL" | "MAINTENANCE";

export interface FactorySummary {
  id: string;
  code: string;
  name: string;
  location: string;
  managerName: string;
  managerEmail: string;
  monthlyCapacity: number;
  productionLines: number;
  activeMachines: number;
  operationalStatus: OperationalStatus;
  commissionedOn: string;
}

export interface FactoryDetail {
  period: ReportingPeriod;
  thresholds: Thresholds;
  factory: FactoryPerformance;
  cards: KpiCardData[];
  trend: TrendSeries;
  products: ProductPerformance[];
}

export interface FilterOption {
  value: string;
  label: string;
}
