import { apiHandler } from "@/lib/api-handler";
import { copyTargetsSchema } from "@/lib/validations/admin";
import { copyPreviousMonth } from "@/services/target.service";

export const POST = apiHandler("targets:manage", async (request, _ctx: unknown, user) =>
  copyPreviousMonth(user, copyTargetsSchema.parse(await request.json()).month),
);
