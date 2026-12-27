import { apiHandler } from "@/lib/api-handler";
import { getAlertFor } from "@/services/alert.service";

export const GET = apiHandler("signed-in", async (_request, ctx: RouteContext<"/api/alerts/[id]">, user) =>
  getAlertFor(user, (await ctx.params).id),
);
