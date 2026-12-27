import { scoped } from "@/lib/access";
import { apiHandler, parseQuery } from "@/lib/api-handler";
import { exportSchema } from "@/lib/validations/query";
import { buildReport } from "@/services/export.service";

/** Downloads a report as an Excel workbook. Errors use the normal JSON envelope. */
export const GET = apiHandler("signed-in", async (request, _ctx: unknown, user) => {
  const { report, ...query } = scoped(user, parseQuery(request, exportSchema));
  const { fileName, content } = await buildReport(report, query, query);
  return new Response(content, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});
