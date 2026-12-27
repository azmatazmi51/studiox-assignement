import { apiHandler, parseQuery } from "@/lib/api-handler";
import { removeTargetSchema, targetSchema, targetsQuerySchema } from "@/lib/validations/admin";
import { getTargetPlan, removeDailyTarget, setTarget } from "@/services/target.service";

export const GET = apiHandler("targets:manage", async (request) => {
  const { month, factoryId } = parseQuery(request, targetsQuerySchema);
  return getTargetPlan(month, factoryId);
});

export const PUT = apiHandler("targets:manage", async (request, _ctx: unknown, user) => {
  const input = targetSchema.parse(await request.json());
  await setTarget(user, input);
  return getTargetPlan(input.date.slice(0, 7), input.factoryId);
});

/** Removes a daily target; the day falls back to its share of the monthly one. */
export const DELETE = apiHandler("targets:manage", async (request, _ctx: unknown, user) => {
  const input = removeTargetSchema.parse(await request.json());
  await removeDailyTarget(user, input);
  return getTargetPlan(input.date.slice(0, 7), input.factoryId);
});
