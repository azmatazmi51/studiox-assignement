import { apiHandler, parseQuery } from "@/lib/api-handler";
import { reportSchema } from "@/lib/validations/query";
import { getFactoryComparison } from "@/services/dashboard.service";

export const GET = apiHandler("company:view", async (request) => {
  const query = parseQuery(request, reportSchema);
  return getFactoryComparison(query, query);
});
