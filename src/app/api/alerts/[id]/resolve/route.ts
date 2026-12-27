import { apiHandler } from "@/lib/api-handler";
import { resolveAlert } from "@/services/alert.service";

export const PATCH = apiHandler(
  "alerts:manage",
  async (_request, ctx: RouteContext<"/api/alerts/[id]/resolve">, user) =>
    resolveAlert((await ctx.params).id, user),
);
