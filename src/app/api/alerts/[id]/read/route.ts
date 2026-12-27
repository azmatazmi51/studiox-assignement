import { apiHandler } from "@/lib/api-handler";
import { readSchema } from "@/lib/validations/query";
import { setAlertRead } from "@/services/alert.service";

export const PATCH = apiHandler(
  "alerts:manage",
  async (request, ctx: RouteContext<"/api/alerts/[id]/read">) => {
    const { id } = await ctx.params;
    const { isRead } = readSchema.parse(await request.json());
    return setAlertRead(id, isRead);
  },
);
