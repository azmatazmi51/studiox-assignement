"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { Domain, Paginated, RecordRows } from "@/types/operations";
import type { PeriodQuery } from "@/types/reporting";

export function useRecords<D extends Domain>(
  domain: D,
  params: PeriodQuery & { factoryId?: string; productId?: string; page: number; pageSize: number },
) {
  return useQuery({
    queryKey: ["records", domain, params],
    queryFn: ({ signal }) =>
      api<Paginated<RecordRows[D]>>(`${domain}/records`, { query: { ...params }, signal }),
    placeholderData: keepPreviousData,
  });
}
