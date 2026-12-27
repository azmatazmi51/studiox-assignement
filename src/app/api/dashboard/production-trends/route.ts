import { scoped } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { trendSchema } from "@/lib/validations/query";
import { getProductionTrend } from "@/services/dashboard.service";

export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const { granularity, ...query } = scoped(user, parseQuery(request, trendSchema));
  return getProductionTrend(query, query, granularity);
});
