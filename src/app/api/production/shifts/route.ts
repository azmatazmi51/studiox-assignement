import { scoped } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { reportSchema } from "@/lib/validations/query";
import { getShiftSummary } from "@/services/factory-portal.service";
import { resolveFilter } from "@/services/performance.service";

export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const query = scoped(user, parseQuery(request, reportSchema));
  return getShiftSummary(query, (await resolveFilter({ factoryId: query.factoryId })).factoryId);
});
