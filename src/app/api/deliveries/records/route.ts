import { apiHandler, parseQuery } from "@/lib/api-handler";
import { assignedFactory, scoped } from "@/lib/access";
import { ENTRY_SCHEMAS } from "@/lib/validations/entries";
import { recordsSchema } from "@/lib/validations/query";
import { submitEntry } from "@/services/entry.service";
import { getRecords } from "@/services/operations.service";

export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const query = scoped(user, parseQuery(request, recordsSchema));
  return getRecords("deliveries", query, query, query);
});

export const POST = apiHandler("submit:deliveries", async (request, _ctx: unknown, user) => {
  const input = ENTRY_SCHEMAS.deliveries.create.parse(await request.json());
  return submitEntry("deliveries", user, assignedFactory(user, input.factoryId), input);
});
