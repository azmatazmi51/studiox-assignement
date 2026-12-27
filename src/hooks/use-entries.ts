"use client";

import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, api } from "@/lib/api-client";
import { formatInteger, formatPercent } from "@/lib/format";
import type { EntryRecord, EntryResult } from "@/types/entry";
import type { EntryPlan } from "@/types/factory-portal";
import type { Domain, Paginated } from "@/types/operations";

export const useEntryPlan = (factoryId: string, date: string) =>
  useQuery({
    queryKey: ["entry-plan", factoryId, date],
    queryFn: ({ signal }) => api<EntryPlan>("factory/plan", { query: { factoryId, date }, signal }),
    placeholderData: keepPreviousData,
  });

export const useEntries = (domain: Domain, factoryId: string, page: number) =>
  useQuery({
    queryKey: ["entries", domain, factoryId, page],
    queryFn: ({ signal }) =>
      api<Paginated<EntryRecord>>("factory/entries", {
        query: { domain, factoryId, page, pageSize: 10 },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

/** Submits, corrects or voids a record, then refreshes everything on screen that depends on it. */
export function useEntryMutation(domain: Domain, message: string, onDone: () => void) {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: ({ method, id, body }: { method: "POST" | "PATCH" | "DELETE"; id?: string; body: unknown }) =>
      api<EntryResult>(`${domain}/records${id ? `/${id}` : ""}`, { method, body }),
    onSuccess: ({ month }) => {
      toast.success(message, {
        description: `${month.label}: ${formatInteger(month.actual)} of ${formatInteger(month.target)} units reported (${formatPercent(month.achievement)})`,
      });
      onDone();
    },
    onError: (error) => {
      // Field errors are shown next to their fields.
      if (!(error instanceof ApiError && error.details.length > 0)) toast.error(error.message);
    },
    onSettled: () => {
      router.refresh();
      return queryClient.invalidateQueries();
    },
  });
}
