import { apiHandler, parseQuery } from "@/lib/api-handler";
import { scoped } from "@/lib/access";
import { reportSchema } from "@/lib/validations/query";
import { getOperationsReport } from "@/services/operations.service";

export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const query = scoped(user, parseQuery(request, reportSchema));
  return getOperationsReport("deliveries", query, query);
});
