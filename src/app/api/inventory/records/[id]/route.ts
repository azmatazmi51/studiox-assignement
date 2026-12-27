import { apiHandler } from "@/lib/api-handler";
import { ENTRY_SCHEMAS, voidSchema } from "@/lib/validations/entries";
import { correctEntry, voidEntry } from "@/services/entry.service";

type Context = RouteContext<"/api/inventory/records/[id]">;

export const PATCH = apiHandler("submit:inventory", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return correctEntry("inventory", user, id, ENTRY_SCHEMAS.inventory.correct.parse(await request.json()));
});

export const DELETE = apiHandler("records:void", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return voidEntry("inventory", user, id, voidSchema.parse(await request.json()));
});
