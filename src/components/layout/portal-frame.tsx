import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { DEFAULT_TIMEZONE } from "@/lib/date-filters";
import { requirePortal } from "@/lib/page-auth";
import type { Portal } from "@/lib/permissions";
import { getFilterOptions } from "@/services/factory.service";
import { getDataWindow } from "@/services/period.service";
import { AppProviders } from "./app-context";
import { AppShell } from "./app-shell";

/** Everything both portals share: the signed-in user, filter options and the shell. */
export async function PortalFrame({ portal, children }: { portal: Portal; children: ReactNode }) {
  const user = await requirePortal(portal);
  const [{ coverage, dataThrough }, { factories, products }, cookieStore] = await Promise.all([
    getDataWindow(),
    getFilterOptions(),
    cookies(),
  ]);
  if (portal === "factory" && user.factories.length === 0) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="text-lg font-semibold">No factory is assigned to your account</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ask management to give you access to a factory.</p>
      </main>
    );
  }
  return (
    <AppProviders
      value={{
        coverage,
        dataThrough,
        timeZone: process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE,
        factories:
          portal === "management"
            ? factories
            : user.factories.map(({ code, name }) => ({ value: code, label: name })),
        products,
        user,
        portal,
        liveMode: process.env.LIVE_UPDATES === "polling" ? "polling" : "sse",
      }}
    >
      <Suspense>
        <AppShell defaultCollapsed={cookieStore.get("nfm_sidebar")?.value === "collapsed"}>
          {children}
        </AppShell>
      </Suspense>
    </AppProviders>
  );
}
