"use client";

import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import type { AlertItem, AlertSummary, EvaluationResult } from "@/types/alert";
import type { Paginated } from "@/types/operations";
import type { PeriodQuery } from "@/types/reporting";

export interface AlertFilters {
  severity?: string;
  status?: string;
  metricType?: string;
  factoryId?: string;
  isRead?: string;
  page?: number;
  pageSize?: number;
}

export type AlertPage = Paginated<AlertItem> & { summary: AlertSummary };

export function useAlerts(period: PeriodQuery, filters: AlertFilters) {
  const query = { ...period, ...filters };
  return useQuery({
    queryKey: ["alerts", query],
    queryFn: ({ signal }) => api<AlertPage>("alerts", { query, signal }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

/** Runs a mutation, then refreshes alert lists, the unread badge and server-rendered pages. */
function useAlertMutation<V, T>(mutationFn: (variables: V) => Promise<T>, message?: (result: T) => string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn,
    onSuccess: (result) => {
      if (message) toast.success(message(result));
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => {
      router.refresh();
      return queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
  });
}

export const useAcknowledgeAlert = () =>
  useAlertMutation(
    (id: string) => api<AlertItem>(`alerts/${id}/acknowledge`, { method: "PATCH" }),
    () => "Alert acknowledged",
  );

export const useResolveAlert = () =>
  useAlertMutation(
    (id: string) => api<AlertItem>(`alerts/${id}/resolve`, { method: "PATCH" }),
    () => "Alert resolved",
  );

export const useSetAlertRead = () =>
  useAlertMutation(({ id, isRead }: { id: string; isRead: boolean }) =>
    api<AlertItem>(`alerts/${id}/read`, { method: "PATCH", body: { isRead } }),
  );

export const useMarkAllRead = (period: PeriodQuery) =>
  useAlertMutation(
    () => api<{ updated: number }>("alerts/read-all", { method: "PATCH", query: { ...period } }),
    ({ updated }) => `${updated} ${updated === 1 ? "alert" : "alerts"} marked as read`,
  );

export const useEvaluateAlerts = (period: PeriodQuery) =>
  useAlertMutation(
    () => api<EvaluationResult>("alerts/evaluate", { method: "POST", query: { ...period } }),
    ({ created, updated, autoResolved }) =>
      created + autoResolved === 0
        ? `Check complete. No new alerts; ${updated} refreshed.`
        : `Check complete. ${created} new, ${updated} refreshed, ${autoResolved} auto-resolved.`,
  );
