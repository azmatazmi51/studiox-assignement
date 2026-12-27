"use client";

import { createContext, use, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api-client";
import type { Portal } from "@/lib/permissions";
import type { SessionUser } from "@/types/auth";
import type { FilterOption } from "@/types/factory";
import type { DayRange } from "@/types/reporting";

export interface AppContextValue {
  /** Latest day with data; a running period is evaluated up to this day. */
  dataThrough: string;
  coverage: DayRange | null;
  timeZone: string;
  factories: FilterOption[];
  products: FilterOption[];
  user: SessionUser;
  portal: Portal;
  /** "sse" also receives pushed events; both modes poll as a fallback. */
  liveMode: "sse" | "polling";
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = use(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProviders");
  return value;
}

export function AppProviders({ value, children }: { value: AppContextValue; children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            // A rejected request (4xx) will not succeed on retry.
            retry: (count, error) =>
              count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
          },
        },
      }),
  );
  return (
    <AppContext value={value}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delay={200}>{children}</TooltipProvider>
      </QueryClientProvider>
    </AppContext>
  );
}
