import { describe, expect, it } from "vitest";
import {
  buildBuckets,
  countDays,
  financialQuarterOf,
  financialQuarterRange,
  formatFinancialYear,
  isValidDay,
  overlapDays,
  resolveReportingPeriod,
  shiftPeriod,
  todayInTimezone,
} from "@/lib/date-filters";

const TODAY = "2026-12-15"; // a Tuesday

describe("reporting periods", () => {
  it("resolves a running week, Monday to Sunday", () => {
    const period = resolveReportingPeriod({ period: "weekly" }, TODAY);
    expect(period).toMatchObject({
      start: "2026-12-14",
      end: "2026-12-20",
      effectiveEnd: TODAY,
      elapsedDays: 2,
      isPartial: true,
      granularity: "daily",
      previous: { start: "2026-12-07", end: "2026-12-08" },
    });
  });
  it("compares a running month with the same number of days", () => {
    const period = resolveReportingPeriod({ period: "monthly" }, TODAY);
    expect(period).toMatchObject({ start: "2026-12-01", end: "2026-12-31", elapsedDays: 15, totalDays: 31 });
    expect(period.previous).toEqual({ start: "2026-11-01", end: "2026-11-15" });
  });
  it("compares a finished month with the whole previous month", () => {
    const period = resolveReportingPeriod({ period: "monthly", startDate: "2026-03-10" }, TODAY);
    expect(period).toMatchObject({ start: "2026-03-01", end: "2026-03-31", isPartial: false });
    expect(period.previous).toEqual({ start: "2026-02-01", end: "2026-02-28" });
  });
  it("caps the comparison at the end of a shorter previous month", () => {
    const period = resolveReportingPeriod({ period: "monthly" }, "2026-03-30");
    expect(period.previous).toEqual({ start: "2026-02-01", end: "2026-02-28" });
  });
  it("compares year to date across a leap day", () => {
    const period = resolveReportingPeriod({ period: "yearly" }, "2028-02-29");
    expect(period.previous).toEqual({ start: "2027-01-01", end: "2027-02-28" });
  });
  it("resolves a running quarter and compares the same number of days", () => {
    const period = resolveReportingPeriod({ period: "quarterly" }, TODAY);
    expect(period).toMatchObject({
      start: "2026-10-01",
      end: "2026-12-31",
      elapsedDays: 76,
      label: "Q3 FY 2026–27",
      granularity: "monthly",
      previous: { start: "2026-07-01", end: "2026-09-14" },
    });
  });
  it.each([
    ["2026-01-01", "Q4 FY 2025–26", "2026-03-31", "2025-10-01", "2025-12-31"],
    ["2026-05-20", "Q1 FY 2026–27", "2026-06-30", "2026-01-01", "2026-03-31"],
    ["2026-09-30", "Q2 FY 2026–27", "2026-09-30", "2026-04-01", "2026-06-30"],
  ])("compares a finished quarter containing %s with the whole previous one", (day, label, end, from, to) => {
    const period = resolveReportingPeriod({ period: "quarterly", startDate: day }, TODAY);
    expect(period).toMatchObject({ label, end, isPartial: false, previous: { start: from, end: to } });
  });
  it("steps back across a calendar year end", () => {
    const period = resolveReportingPeriod({ period: "quarterly", startDate: "2026-01-01" }, TODAY);
    expect(shiftPeriod(period, -1)).toEqual({ period: "quarterly", startDate: "2025-10-01" });
  });
  it("numbers quarters by financial year, starting in April", () => {
    expect(financialQuarterOf("2026-03-31")).toEqual({ financialYear: 2025, quarter: 4 });
    expect(financialQuarterOf("2026-04-01")).toEqual({ financialYear: 2026, quarter: 1 });
    expect(financialQuarterRange({ financialYear: 2026, quarter: 4 })).toEqual({
      start: "2027-01-01",
      end: "2027-03-31",
    });
    expect(formatFinancialYear(2099)).toBe("FY 2099–00");
  });
  it("compares a custom range with the days right before it", () => {
    const period = resolveReportingPeriod(
      { period: "custom", startDate: "2026-06-11", endDate: "2026-06-20" },
      TODAY,
    );
    expect(period.previous).toEqual({ start: "2026-06-01", end: "2026-06-10" });
  });
  it("has no elapsed days when entirely in the future", () => {
    const period = resolveReportingPeriod({ period: "monthly", startDate: "2027-05-01" }, TODAY);
    expect(period.elapsedDays).toBe(0);
  });
  it("rejects reversed or incomplete custom ranges", () => {
    expect(() =>
      resolveReportingPeriod({ period: "custom", startDate: "2026-02-02", endDate: "2026-02-01" }, TODAY),
    ).toThrow(RangeError);
    expect(() => resolveReportingPeriod({ period: "custom", startDate: "2026-02-02" }, TODAY)).toThrow(
      RangeError,
    );
  });
  it("steps to neighbouring periods", () => {
    const month = resolveReportingPeriod({ period: "monthly", startDate: "2026-01-31" }, TODAY);
    expect(shiftPeriod(month, -1)).toEqual({ period: "monthly", startDate: "2025-12-01" });
    expect(shiftPeriod(month, 1)).toEqual({ period: "monthly", startDate: "2026-02-01" });
  });
});

describe("aggregation buckets", () => {
  it("splits a month into weeks clipped to its boundaries", () => {
    const buckets = buildBuckets({ start: "2026-12-01", end: "2026-12-31" }, "weekly");
    expect(buckets.map(({ start, end }) => [start, end])).toEqual([
      ["2026-12-01", "2026-12-06"],
      ["2026-12-07", "2026-12-13"],
      ["2026-12-14", "2026-12-20"],
      ["2026-12-21", "2026-12-27"],
      ["2026-12-28", "2026-12-31"],
    ]);
  });
  it("splits a year into twelve months", () => {
    const buckets = buildBuckets({ start: "2026-01-01", end: "2026-12-31" }, "monthly");
    expect(buckets).toHaveLength(12);
    expect(buckets[1]).toMatchObject({ start: "2026-02-01", end: "2026-02-28" });
  });
  it.each(["daily", "weekly", "monthly", "yearly"] as const)(
    "%s buckets cover every day once",
    (granularity) => {
      const range = { start: "2025-11-13", end: "2026-03-05" };
      const buckets = buildBuckets(range, granularity);
      expect(buckets.reduce((days, bucket) => days + countDays(bucket), 0)).toBe(countDays(range));
      expect(buckets[0].start).toBe(range.start);
      expect(buckets.at(-1)!.end).toBe(range.end);
    },
  );
});

describe("calendar days", () => {
  it("rejects impossible and malformed dates", () => {
    expect(isValidDay("2028-02-29")).toBe(true);
    for (const value of ["2026-02-29", "2026-13-01", "2026-1-1", "", "tomorrow"]) {
      expect(isValidDay(value)).toBe(false);
    }
  });
  it("derives today in the business timezone, not the server's", () => {
    const instant = new Date("2026-12-31T20:00:00Z"); // already 1 January in India
    expect(todayInTimezone("Asia/Kolkata", instant)).toBe("2027-01-01");
    expect(todayInTimezone("America/New_York", instant)).toBe("2026-12-31");
  });
  it("counts shared days", () => {
    const june = { start: "2026-06-01", end: "2026-06-30" };
    expect(overlapDays(june, { start: "2026-06-25", end: "2026-07-10" })).toBe(6);
    expect(overlapDays(june, { start: "2026-07-01", end: "2026-07-10" })).toBe(0);
  });
});

describe("a day that is still being reported", () => {
  it("is part of the period but not of the comparison", () => {
    const period = resolveReportingPeriod({ period: "monthly" }, "2026-12-24", "2026-12-23");
    expect(period.effectiveEnd).toBe("2026-12-24");
    expect(period.previous).toEqual({ start: "2026-11-01", end: "2026-11-23" });
  });
});
