import { apiHandler } from "@/lib/api-handler";
import { ENTRY_SCHEMAS, voidSchema } from "@/lib/validations/entries";
import { correctEntry, voidEntry } from "@/services/entry.service";

type Context = RouteContext<"/api/deliveries/records/[id]">;

export const PATCH = apiHandler("submit:deliveries", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return correctEntry("deliveries", user, id, ENTRY_SCHEMAS.deliveries.correct.parse(await request.json()));
});

export const DELETE = apiHandler("records:void", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return voidEntry("deliveries", user, id, voidSchema.parse(await request.json()));
});
