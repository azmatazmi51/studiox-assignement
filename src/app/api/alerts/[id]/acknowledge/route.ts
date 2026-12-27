import { apiHandler } from "@/lib/api-handler";
import { acknowledgeAlert, getAlertFor } from "@/services/alert.service";

export const PATCH = apiHandler(
  "alerts:acknowledge",
  async (_request, ctx: RouteContext<"/api/alerts/[id]/acknowledge">, user) => {
    const { id } = await getAlertFor(user, (await ctx.params).id);
    return acknowledgeAlert(id, user);
  },
);
