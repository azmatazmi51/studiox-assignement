import { isManagement } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { auditSchema } from "@/lib/validations/admin";
import { listAudit } from "@/services/audit.service";

/** Factory users see the history of their own factories only. */
export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const query = parseQuery(request, auditSchema);
  const factoryIds = isManagement(user) ? undefined : user.factories.map(({ id }) => id);
  return listAudit({ ...query, factoryIds }, query);
});
