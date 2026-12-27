"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useApp } from "./app-context";
import { BrandMark, BrandName } from "./brand";
import { DateFilter } from "./date-filter";
import { FactorySwitcher } from "./factory-switcher";
import { LiveUpdates } from "./live-updates";
import { NotificationsMenu } from "./notifications-menu";
import { PeriodStatus } from "./period-status";
import { SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

export const SIDEBAR_COOKIE = "nfm_sidebar";

/** Pages about plans and accounts, which have no reporting period. */
const WITHOUT_PERIOD = [
  "/management/targets",
  "/management/users",
  "/management/audit",
  "/management/settings",
];

export function AppShell({ defaultCollapsed, children }: { defaultCollapsed: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { portal } = useApp();
  const pathname = usePathname();
  const hasPeriod =
    portal === "management"
      ? !WITHOUT_PERIOD.some((path) => pathname.startsWith(path))
      : pathname === "/factory/reports";

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-card px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-200 motion-reduce:transition-none lg:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div
          className={cn("flex h-16 items-center gap-3 px-4 text-white", collapsed && "justify-center px-0")}
        >
          <BrandMark />
          {!collapsed && <BrandName portal={portal} />}
        </div>
        <div className="flex-1 overflow-y-auto border-t border-sidebar-border">
          <SidebarNav collapsed={collapsed} />
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "flex h-12 items-center gap-3 border-t border-sidebar-border px-5 text-sm outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && "Collapse"}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-card">
          <div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-6">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" />
                }
              >
                <Menu />
              </SheetTrigger>
              <SheetContent
                side="left"
                showCloseButton={false}
                className="w-64 gap-0 border-sidebar-border bg-sidebar text-sidebar-foreground"
              >
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-4 text-white">
                  <BrandMark />
                  <BrandName portal={portal} />
                </div>
                <SidebarNav onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className={cn("flex items-center gap-2.5 lg:hidden", collapsed && "lg:flex")}>
              <BrandMark className="size-7 lg:hidden" />
              <BrandName portal={portal} className="hidden sm:flex" />
            </div>

            {portal === "factory" && <FactorySwitcher />}
            {hasPeriod && (
              <>
                <PeriodStatus />
                <div className="order-last flex w-full xl:order-none xl:ml-auto xl:w-auto">
                  <DateFilter />
                </div>
              </>
            )}
            <div className={cn("ml-auto flex items-center gap-1", hasPeriod && "xl:ml-0")}>
              <LiveUpdates />
              {portal === "management" && <NotificationsMenu />}
              <UserMenu />
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 md:px-6 md:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
