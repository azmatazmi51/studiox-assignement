import { apiHandler, parseQuery } from "@/lib/api-handler";
import { periodSchema } from "@/lib/validations/query";
import { markAllRead } from "@/services/alert.service";

export const PATCH = apiHandler("alerts:manage", async (request) =>
  markAllRead(parseQuery(request, periodSchema)),
);
