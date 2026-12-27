import type { AlertType } from "./metrics";

export type AlertSeverity = "WARNING" | "CRITICAL";
export type AlertStatus = "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";

export interface AlertItem {
  id: string;
  factoryId: string;
  factoryCode: string;
  factoryName: string;
  factoryLocation: string;
  metricType: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  recommendation: string;
  periodType: "DAILY" | "WEEKLY" | "MONTHLY" | "CUSTOM";
  periodStart: string;
  periodEnd: string;
  evaluatedThrough: string;
  metricValue: number;
  thresholdValue: number;
  /** Expected units for the elapsed part of the period (production alerts only). */
  targetQuantity: number | null;
  actualQuantity: number | null;
  shortfallQuantity: number | null;
  fullPeriodTarget: number | null;
  status: AlertStatus;
  isRead: boolean;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  createdAt: string;
}

export interface AlertSummary {
  total: number;
  open: number;
  unread: number;
  critical: number;
  warning: number;
  resolved: number;
}

export interface EvaluationResult {
  created: number;
  updated: number;
  autoResolved: number;
  periods: string[];
}
