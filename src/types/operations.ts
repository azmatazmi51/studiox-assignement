import type { FactoryPerformance, KpiCardData, ProductPerformance, TrendSeries } from "./dashboard";
import type { Kpis, Thresholds } from "./metrics";
import type { ReportingPeriod } from "./reporting";
import type { Shift } from "@/lib/planning";

export const DOMAINS = ["production", "equipment", "deliveries", "quality", "inventory"] as const;
export type Domain = (typeof DOMAINS)[number];

export interface OperationsReport {
  period: ReportingPeriod;
  thresholds: Thresholds;
  cards: KpiCardData[];
  kpis: Kpis;
  trend: TrendSeries;
  factories: FactoryPerformance[];
  products: ProductPerformance[];
}

export interface DeliveryBacklog {
  openOrders: number;
  overdueOrders: number;
}

interface RecordBase {
  id: string;
  date: string;
  factoryCode: string;
  factoryName: string;
}

export interface ProductionRow extends RecordBase {
  product: string;
  planned: number;
  actual: number;
  defective: number;
  shift: Shift;
}
export interface EquipmentRow extends RecordBase {
  availableMinutes: number;
  operatingMinutes: number;
  downtimeMinutes: number;
  totalUnits: number;
  goodUnits: number;
}
export interface DeliveryRow extends RecordBase {
  orderId: string;
  customer: string;
  quantity: number;
  orderDate: string;
  expectedDate: string;
  status: "PENDING" | "ON_TIME" | "LATE";
}
export interface QualityRow extends RecordBase {
  product: string;
  inspected: number;
  firstPass: number;
  defective: number;
  reworked: number;
}
export interface InventoryRow extends RecordBase {
  product: string;
  opening: number;
  received: number;
  issued: number;
  damaged: number;
  closing: number;
  value: number;
}

export interface RecordRows {
  production: ProductionRow;
  equipment: EquipmentRow;
  deliveries: DeliveryRow;
  quality: QualityRow;
  inventory: InventoryRow;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
