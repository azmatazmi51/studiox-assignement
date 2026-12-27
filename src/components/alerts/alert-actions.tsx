"use client";

import { Check, CheckCheck, Mail, MailOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAcknowledgeAlert, useResolveAlert, useSetAlertRead } from "@/hooks/use-alerts";
import { useApp } from "@/components/layout/app-context";
import { can } from "@/lib/permissions";
import type { AlertItem } from "@/types/alert";

/** Acknowledge, resolve and read/unread buttons, limited to what the status allows. */
export function AlertActions({ alert, size = "sm" }: { alert: AlertItem; size?: "sm" | "default" }) {
  const { user } = useApp();
  const mayManage = can(user.role, "alerts:manage");
  const acknowledge = useAcknowledgeAlert();
  const resolve = useResolveAlert();
  const setRead = useSetAlertRead();
  const isPending = acknowledge.isPending || resolve.isPending || setRead.isPending;
  const context = `${alert.title}, ${alert.factoryName}`;
  const readLabel = alert.isRead ? "Mark as unread" : "Mark as read";

  return (
    <div className="flex items-center justify-end gap-1.5">
      {alert.status === "ACTIVE" && can(user.role, "alerts:acknowledge") && (
        <Button
          variant="outline"
          size={size}
          disabled={isPending}
          aria-label={`Acknowledge: ${context}`}
          onClick={() => acknowledge.mutate(alert.id)}
        >
          <Check /> Acknowledge
        </Button>
      )}
      {alert.status !== "RESOLVED" && mayManage && (
        <Button
          variant={size === "sm" ? "outline" : "default"}
          size={size}
          disabled={isPending}
          aria-label={`Resolve: ${context}`}
          onClick={() => resolve.mutate(alert.id)}
        >
          <CheckCheck /> Resolve
        </Button>
      )}
      {mayManage && (
        <Button
          variant="ghost"
          size={size === "sm" ? "icon-sm" : "icon"}
          disabled={isPending}
          aria-label={`${readLabel}: ${context}`}
          title={readLabel}
          onClick={() => setRead.mutate({ id: alert.id, isRead: !alert.isRead })}
        >
          {alert.isRead ? <MailOpen /> : <Mail />}
        </Button>
      )}
    </div>
  );
}
