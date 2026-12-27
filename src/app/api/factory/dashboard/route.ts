import { assignedFactory } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { factorySchema } from "@/lib/validations/query";
import { getFactoryDashboard } from "@/services/factory-portal.service";

export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) =>
  getFactoryDashboard(assignedFactory(user, parseQuery(request, factorySchema).factoryId)),
);
