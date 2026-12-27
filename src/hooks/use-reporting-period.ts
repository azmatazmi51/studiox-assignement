"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/layout/app-context";
import { toSearchParams } from "@/lib/api-client";
import { resolveReportingPeriod } from "@/lib/date-filters";
import { periodSchema } from "@/lib/validations/query";
import type { PeriodQuery } from "@/types/reporting";

/** The URL is the single source of truth for the global date filter. */
export function useReportingPeriod() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { dataThrough, portal } = useApp();

  const { query, period } = useMemo(() => {
    const parsed = periodSchema.safeParse(Object.fromEntries(searchParams));
    // An invalid URL is reported by the page itself; the filter falls back to the default.
    const query: PeriodQuery = parsed.success ? parsed.data : { period: "monthly" };
    return { query, period: resolveReportingPeriod(query, dataThrough) };
  }, [searchParams, dataThrough]);

  // In the factory portal factoryId is the plant the user works on, not a page filter.
  const factoryId = portal === "factory" ? (searchParams.get("factoryId") ?? undefined) : undefined;
  const carried = toSearchParams({
    ...(searchParams.has("period") && query),
    factoryId,
  }).toString();

  return {
    query,
    period,
    /** Adds the selected period, and plant, to a link so they survive navigation. */
    withPeriod: (href: string) => (carried ? `${href}?${carried}` : href),
    /** Changes the period and keeps other filters on the page. */
    setPeriod: (next: PeriodQuery) => {
      const params = new URLSearchParams(searchParams);
      for (const key of ["period", "startDate", "endDate", "page"]) params.delete(key);
      for (const [key, value] of toSearchParams({ ...next })) params.set(key, value);
      router.push(`${pathname}?${params}`, { scroll: false });
    },
    /** Sets or clears a page-level filter such as factoryId, returning to the first page. */
    setFilter: (key: string, value: string | null) => {
      const params = new URLSearchParams(searchParams);
      params.delete("page");
      if (value) params.set(key, value);
      else params.delete(key);
      router.push(`${pathname}?${params}`, { scroll: false });
    },
    searchParams,
  };
}
