"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { LiveEvent } from "@/types/live";
import { useApp } from "./app-context";

const VERSION_KEY = ["data-version"];
const POLL_MS = 30_000;

/**
 * Keeps the screen current without a page reload. The version token decides when to refresh:
 * polling reads it every 30 seconds, and a pushed event only makes that check happen now.
 */
export function LiveUpdates() {
  const { user, portal, liveMode } = useApp();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [isConnected, setConnected] = useState(false);
  const seen = useRef<string | undefined>(undefined);

  const { data, isError } = useQuery({
    queryKey: VERSION_KEY,
    queryFn: ({ signal }) => api<{ version: string }>("updates", { signal }),
    refetchInterval: POLL_MS,
  });
  const version = data?.version;

  useEffect(() => {
    if (version === undefined) return;
    const previous = seen.current;
    seen.current = version;
    if (previous === undefined || previous === version) return;
    void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== VERSION_KEY[0] });
    router.refresh();
  }, [version, queryClient, router]);

  useEffect(() => {
    if (liveMode !== "sse") return;
    const source = new EventSource("/api/updates/stream");
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = ({ data }) => {
      const event = JSON.parse(data) as LiveEvent;
      void queryClient.invalidateQueries({ queryKey: VERSION_KEY });
      if (event.userId !== user.id && (portal === "management" || event.kind === "target")) {
        toast.info(event.message);
      }
    };
    return () => source.close();
  }, [liveMode, portal, user.id, queryClient]);

  const label = isError ? "Offline" : isConnected ? "Live" : "Auto-refresh";
  const hint = isError
    ? "The server cannot be reached. The figures may be out of date."
    : isConnected
      ? "New submissions appear here as they are saved."
      : "New submissions appear within 30 seconds.";
  return (
    <span
      role="status"
      title={hint}
      className="hidden items-center gap-1.5 px-2 text-xs text-muted-foreground sm:inline-flex"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          isError ? "bg-critical" : isConnected ? "bg-success" : "bg-chart-2",
        )}
      />
      {label}
    </span>
  );
}
