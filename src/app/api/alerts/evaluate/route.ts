import { apiHandler, parseQuery } from "@/lib/api-handler";
import { periodSchema } from "@/lib/validations/query";
import { evaluateAlerts } from "@/services/alert.service";

/** Runs the alert engine for the selected period. Safe to call repeatedly. */
export const POST = apiHandler("alerts:manage", async (request) =>
  evaluateAlerts(parseQuery(request, periodSchema)),
);
