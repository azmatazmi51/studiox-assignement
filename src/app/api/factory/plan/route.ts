import { assignedFactory } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { factorySchema } from "@/lib/validations/query";
import { getEntryPlan } from "@/services/factory-portal.service";

/** Targets and records of one day, behind the entry forms. */
export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const { factoryId, date } = parseQuery(request, factorySchema);
  return getEntryPlan(assignedFactory(user, factoryId).id, date);
});
