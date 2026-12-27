import { AuditList } from "@/components/admin/audit-list";
import { LinkButton } from "@/components/shared/link-button";
import { EmptyState } from "@/components/shared/states";
import { cn } from "@/lib/utils";
import type { AuditItem } from "@/types/audit";

export function RecentActivity({
  items,
  timeZone,
  className,
}: {
  items: AuditItem[];
  timeZone: string;
  className?: string;
}) {
  return (
    <section aria-label="Recent activity" className={cn("rounded-lg border bg-card", className)}>
      <div className="flex items-center justify-between gap-3 p-4">
        <h2 className="text-base font-medium">Recent activity</h2>
        <LinkButton variant="outline" size="sm" href="/management/audit">
          Open audit log
        </LinkButton>
      </div>
      {items.length === 0 ? (
        <EmptyState title="No activity yet">
          Submissions and corrections by the factories appear here.
        </EmptyState>
      ) : (
        <div className="border-t">
          <AuditList items={items} timeZone={timeZone} compact />
        </div>
      )}
    </section>
  );
}
