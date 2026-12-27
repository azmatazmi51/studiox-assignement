import { DEFAULT_TIMEZONE, addToDay, resolveReportingPeriod, todayInTimezone } from "@/lib/date-filters";
import type { DayRange, PeriodQuery, ReportingPeriod } from "@/types/reporting";
import { fetchDataCoverage } from "./metrics.repository";

export interface PeriodContext {
  period: ReportingPeriod;
  /** Days with recorded data, or null when the database is empty. */
  coverage: DayRange | null;
  /**
   * Set while today is still being reported: the finished days, which are what the comparison
   * with the previous period uses. Otherwise an ordinary morning would look like a drop.
   */
  comparable: DayRange | null;
  /** False when the comparison period starts before the first record. */
  hasPrevious: boolean;
}

/** Latest day that has data and is not in the future, in the business timezone. */
export async function getDataWindow(): Promise<{ coverage: DayRange | null; dataThrough: string }> {
  const today = todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);
  const coverage = await fetchDataCoverage();
  const dataThrough = coverage && coverage.end < today ? coverage.end : today;
  return { coverage, dataThrough };
}

export async function resolvePeriodContext(query: PeriodQuery): Promise<PeriodContext> {
  const { coverage, dataThrough } = await getDataWindow();
  const today = todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);
  const lastFinished = dataThrough === today ? addToDay(today, -1) : dataThrough;
  const period = resolveReportingPeriod(query, dataThrough, lastFinished);
  const isRunning =
    period.elapsedDays > 0 && period.effectiveEnd > lastFinished && period.start <= lastFinished;
  return {
    period,
    comparable: isRunning ? { start: period.start, end: lastFinished } : null,
    coverage,
    hasPrevious: coverage !== null && period.previous.start >= coverage.start,
  };
}
