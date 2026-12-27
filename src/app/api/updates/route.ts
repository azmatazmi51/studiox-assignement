import { isManagement } from "@/lib/access";
import { apiHandler } from "@/lib/api-handler";
import { getDataVersion } from "@/services/events.service";

/** A token that changes with the data. Screens poll it and reload only when it differs. */
export const GET = apiHandler("signed-in", async (_request, _ctx: unknown, user) => ({
  version: await getDataVersion(isManagement(user) ? undefined : user.factories.map(({ id }) => id)),
}));
