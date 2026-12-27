import { apiHandler, parseQuery } from "@/lib/api-handler";
import { DEFAULT_TIMEZONE, todayInTimezone } from "@/lib/date-filters";
import { submissionsSchema } from "@/lib/validations/query";
import { getDaySubmissions } from "@/services/submission.service";

/** What every factory has submitted for a day; today by default. */
export const GET = apiHandler("company:view", async (request) => {
  const { date = todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE) } = parseQuery(
    request,
    submissionsSchema,
  );
  return { day: date, factories: await getDaySubmissions({ start: date, end: date }) };
});
