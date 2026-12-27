"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { cn } from "@/lib/utils";
import { useApp } from "./app-context";
import { NAVIGATION } from "./navigation";

export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { portal } = useApp();
  const { withPeriod } = useReportingPeriod();

  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5 p-2">
      {NAVIGATION[portal].map(({ href, label, icon: Icon }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);
        const link = (
          <Link
            href={withPeriod(href)}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            aria-label={collapsed ? label : undefined}
            className={cn(
              "flex h-9 items-center gap-3 rounded-md px-3 text-sm outline-none transition-colors",
              "hover:bg-sidebar-accent/60 hover:text-white focus-visible:ring-2 focus-visible:ring-sidebar-ring",
              isActive && "bg-sidebar-accent font-medium text-white",
              collapsed && "justify-center px-0",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">{label}</span>}
          </Link>
        );
        if (!collapsed) return <div key={href}>{link}</div>;
        return (
          <Tooltip key={href}>
            <TooltipTrigger render={link} />
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}
