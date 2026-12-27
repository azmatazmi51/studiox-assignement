import type { Portal } from "@/lib/permissions";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="7" fill="#1d64c8" />
      <path
        d="M9 23V9l14 14V9"
        fill="none"
        stroke="#fff"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandName({ portal, className }: { portal: Portal; className?: string }) {
  return (
    <span className={cn("flex min-w-0 flex-col leading-tight", className)}>
      <span className="truncate text-sm font-semibold tracking-wide">NEXORA ELECTRONICS</span>
      <span className="truncate text-xs opacity-75">
        {portal === "management" ? "Management Portal" : "Factory Portal"}
      </span>
    </span>
  );
}
