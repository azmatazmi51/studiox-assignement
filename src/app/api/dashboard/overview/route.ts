import { scoped } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { reportSchema } from "@/lib/validations/query";
import { getDashboardOverview } from "@/services/dashboard.service";

export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const query = scoped(user, parseQuery(request, reportSchema));
  return getDashboardOverview(query, query);
});
