import type { z } from "zod";
import { reportSchema } from "@/lib/validations/query";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Validates a page's URL filters with the same schema the API uses. */
export async function readReportParams(
  searchParams: SearchParams,
): Promise<{ ok: true; query: z.output<typeof reportSchema> } | { ok: false; message: string }> {
  const raw = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  const result = reportSchema.safeParse(raw);
  return result.success
    ? { ok: true, query: result.data }
    : { ok: false, message: result.error.issues[0].message };
}
