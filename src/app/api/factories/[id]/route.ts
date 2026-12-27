import { scoped } from "@/lib/access";
import { apiHandler } from "@/lib/api-handler";
import { getFactory } from "@/services/factory.service";

export const GET = apiHandler(
  "signed-in",
  async (_request, ctx: RouteContext<"/api/factories/[id]">, user) => {
    const { id } = await ctx.params;
    const { factoryId } = scoped(user, { factoryId: id });
    return getFactory(factoryId ?? id);
  },
);
