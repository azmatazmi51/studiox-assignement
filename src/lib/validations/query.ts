import { z } from "zod";
import { MAX_CUSTOM_RANGE_DAYS, countDays, isValidDay } from "@/lib/date-filters";
import { GRANULARITIES, PERIOD_TYPES } from "@/types/reporting";
import { EXPORT_REPORTS } from "@/types/export";
import { ALERT_TYPES } from "@/types/metrics";
import { DOMAINS } from "@/types/operations";

/** Treats `?factoryId=` the same as leaving the parameter out. */
export const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

export const day = z.string().refine(isValidDay, "Use a valid calendar date in yyyy-MM-dd format.");
export const identifier = z.string().trim().min(1).max(64);

const periodShape = {
  period: optional(z.enum(PERIOD_TYPES)).transform((value) => value ?? ("monthly" as const)),
  startDate: optional(day),
  endDate: optional(day),
};

interface PeriodFields {
  period: (typeof PERIOD_TYPES)[number];
  startDate?: string;
  endDate?: string;
}

function checkPeriod(value: PeriodFields, ctx: z.RefinementCtx) {
  const { period, startDate, endDate } = value;
  const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });

  if (period === "custom") {
    if (!startDate) issue("startDate", "A custom period needs a start date.");
    if (!endDate) issue("endDate", "A custom period needs an end date.");
  }
  if (startDate && endDate) {
    if (startDate > endDate) {
      issue("endDate", "The end date must be on or after the start date.");
    } else if (countDays({ start: startDate, end: endDate }) > MAX_CUSTOM_RANGE_DAYS) {
      issue("endDate", `A range can cover at most ${MAX_CUSTOM_RANGE_DAYS} days.`);
    }
  }
}

const dimensionShape = { factoryId: optional(identifier), productId: optional(identifier) };
export const pagingShape = {
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
};

export const periodSchema = z.object(periodShape).superRefine(checkPeriod);

export const reportSchema = z.object({ ...periodShape, ...dimensionShape }).superRefine(checkPeriod);

export const exportSchema = z
  .object({ ...periodShape, ...dimensionShape, report: z.enum(EXPORT_REPORTS) })
  .superRefine(checkPeriod);

export const trendSchema = z
  .object({ ...periodShape, ...dimensionShape, granularity: optional(z.enum(GRANULARITIES)) })
  .superRefine(checkPeriod);

export const recordsSchema = z
  .object({ ...periodShape, ...dimensionShape, ...pagingShape })
  .superRefine(checkPeriod);

export const alertsSchema = z
  .object({
    ...periodShape,
    ...pagingShape,
    factoryId: optional(identifier),
    severity: optional(z.enum(["WARNING", "CRITICAL"])),
    status: optional(z.enum(["OPEN", "ACTIVE", "ACKNOWLEDGED", "RESOLVED"])),
    metricType: optional(z.enum(ALERT_TYPES)),
    isRead: optional(z.enum(["true", "false"])).transform((value) =>
      value === undefined ? undefined : value === "true",
    ),
  })
  .superRefine(checkPeriod);

export const submissionsSchema = z.object({ date: optional(day) });
export const factorySchema = z.object({ factoryId: optional(identifier), date: optional(day) });
export const entriesSchema = z.object({
  ...pagingShape,
  factoryId: optional(identifier),
  domain: z.enum(DOMAINS),
});

export const readSchema = z.object({ isRead: z.boolean() });
