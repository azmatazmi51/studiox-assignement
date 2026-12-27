import { assignedFactory } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { entriesSchema } from "@/lib/validations/query";
import { listEntries } from "@/services/entry.service";

/** Records that can still be corrected. */
export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const query = parseQuery(request, entriesSchema);
  return listEntries(query.domain, user, assignedFactory(user, query.factoryId).id, query);
});
