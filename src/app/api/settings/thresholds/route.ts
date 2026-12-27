import { apiHandler } from "@/lib/api-handler";
import { thresholdsSchema } from "@/lib/validations/settings";
import { evaluateCurrentPeriods } from "@/services/alert.service";
import { getThresholds, updateThresholds } from "@/services/settings.service";

export const GET = apiHandler("signed-in", async () => getThresholds());

/** Saves thresholds, then re-evaluates the current week and month against them. */
export const PUT = apiHandler("settings:manage", async (request, _ctx: unknown, user) => {
  const thresholds = await updateThresholds(thresholdsSchema.parse(await request.json()), user.id);
  return { thresholds, evaluation: await evaluateCurrentPeriods() };
});
