import { apiHandler } from "@/lib/api-handler";
import { ENTRY_SCHEMAS, voidSchema } from "@/lib/validations/entries";
import { correctEntry, voidEntry } from "@/services/entry.service";

type Context = RouteContext<"/api/quality/records/[id]">;

export const PATCH = apiHandler("submit:quality", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return correctEntry("quality", user, id, ENTRY_SCHEMAS.quality.correct.parse(await request.json()));
});

export const DELETE = apiHandler("records:void", async (request, ctx: Context, user) => {
  const { id } = await ctx.params;
  return voidEntry("quality", user, id, voidSchema.parse(await request.json()));
});
