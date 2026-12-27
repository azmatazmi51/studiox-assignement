export const PERIOD_TYPES = ["weekly", "monthly", "quarterly", "yearly", "custom"] as const;
export type PeriodType = (typeof PERIOD_TYPES)[number];

export const GRANULARITIES = ["daily", "weekly", "monthly", "yearly"] as const;
export type Granularity = (typeof GRANULARITIES)[number];

/** A calendar day, `yyyy-MM-dd`. Never carries a time or a timezone. */
export type Day = string;

export interface DayRange {
  start: Day;
  end: Day;
}

export interface PeriodQuery {
  period: PeriodType;
  startDate?: Day;
  endDate?: Day;
}

export interface ReportingPeriod extends DayRange {
  type: PeriodType;
  /** Last day with data: the period end once closed, otherwise the latest day on record. */
  effectiveEnd: Day;
  totalDays: number;
  elapsedDays: number;
  /** True while the period is still running. */
  isPartial: boolean;
  /** Equivalent preceding period, cut to the same elapsed length. */
  previous: DayRange;
  granularity: Granularity;
  label: string;
  previousLabel: string;
}

export interface Bucket extends DayRange {
  label: string;
}
