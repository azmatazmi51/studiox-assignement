import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AlertSeverity, AlertStatus } from "@/types/alert";
import type { OperationalStatus } from "@/types/factory";
import type { HealthStatus } from "@/types/metrics";

type Tone = "success" | "warning" | "critical" | "neutral" | "info";

const TONES: Record<Tone, string> = {
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  critical: "bg-critical-soft text-critical-ink",
  neutral: "bg-muted text-muted-foreground",
  info: "bg-primary/10 text-primary",
};

function Pill({ tone, icon: Icon, label }: { tone: Tone; icon?: LucideIcon; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap",
        TONES[tone],
      )}
    >
      {Icon && <Icon className="size-3" aria-hidden="true" />}
      {label}
    </span>
  );
}

/** Status is always icon + label, never colour alone. */
export const HEALTH: Record<HealthStatus, { tone: Tone; icon: LucideIcon; label: string; color: string }> = {
  healthy: { tone: "success", icon: CircleCheck, label: "Healthy", color: "var(--success)" },
  warning: { tone: "warning", icon: TriangleAlert, label: "Warning", color: "var(--warning)" },
  critical: { tone: "critical", icon: CircleAlert, label: "Critical", color: "var(--critical)" },
  no_data: { tone: "neutral", icon: CircleDashed, label: "No data", color: "var(--chart-2)" },
};

export function HealthBadge({ status }: { status: HealthStatus }) {
  const { tone, icon, label } = HEALTH[status];
  return <Pill tone={tone} icon={icon} label={label} />;
}

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  return <HealthBadge status={severity === "CRITICAL" ? "critical" : "warning"} />;
}

const ALERT_STATUS: Record<AlertStatus, { tone: Tone; label: string }> = {
  ACTIVE: { tone: "info", label: "Active" },
  ACKNOWLEDGED: { tone: "neutral", label: "Acknowledged" },
  RESOLVED: { tone: "success", label: "Resolved" },
};
export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  return <Pill {...ALERT_STATUS[status]} />;
}

const OPERATIONAL: Record<OperationalStatus, { tone: Tone; label: string }> = {
  OPERATIONAL: { tone: "success", label: "Operational" },
  PARTIAL: { tone: "warning", label: "Partially operational" },
  MAINTENANCE: { tone: "info", label: "Under maintenance" },
};
export function OperationalBadge({ status }: { status: OperationalStatus }) {
  return <Pill {...OPERATIONAL[status]} />;
}
