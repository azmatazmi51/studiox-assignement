import { apiHandler } from "@/lib/api-handler";
import { ENTRY_SCHEMAS, voidSchema } from "@/lib/validations/entries";
import { correctEntry, voidEntry } from "@/services/entry.service";

type Context = RouteContext<"/api/production/records/[id]">;

export const PATCH = apiHandler("submit:production", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return correctEntry("production", user, id, ENTRY_SCHEMAS.production.correct.parse(await request.json()));
});

export const DELETE = apiHandler("records:void", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return voidEntry("production", user, id, voidSchema.parse(await request.json()));
});
