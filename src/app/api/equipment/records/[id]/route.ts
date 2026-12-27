import { apiHandler } from "@/lib/api-handler";
import { ENTRY_SCHEMAS, voidSchema } from "@/lib/validations/entries";
import { correctEntry, voidEntry } from "@/services/entry.service";

type Context = RouteContext<"/api/equipment/records/[id]">;

export const PATCH = apiHandler("submit:equipment", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return correctEntry("equipment", user, id, ENTRY_SCHEMAS.equipment.correct.parse(await request.json()));
});

export const DELETE = apiHandler("records:void", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return voidEntry("equipment", user, id, voidSchema.parse(await request.json()));
});
