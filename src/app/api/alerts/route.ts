import { scoped } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { alertsSchema } from "@/lib/validations/query";
import { listAlerts } from "@/services/alert.service";

export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const query = scoped(user, parseQuery(request, alertsSchema));
  return listAlerts(query, query, query);
});
