"use client";

import { ErrorState } from "@/components/shared/states";

export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="rounded-lg border bg-card">
      <ErrorState
        message="The figures for this page are unavailable right now. Check that the database is running, then try again."
        onRetry={retry}
      />
    </div>
  );
}
