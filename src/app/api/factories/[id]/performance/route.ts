import { scoped } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { periodSchema } from "@/lib/validations/query";
import { getFactoryDetail } from "@/services/factory.service";

export const GET = apiHandler(
  "signed-in",
  async (request, ctx: RouteContext<"/api/factories/[id]/performance">, user) => {
    const { id } = await ctx.params;
    const { factoryId } = scoped(user, { factoryId: id });
    return getFactoryDetail(factoryId ?? id, parseQuery(request, periodSchema));
  },
);
