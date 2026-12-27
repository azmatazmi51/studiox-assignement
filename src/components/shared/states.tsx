import { LinkButton } from "./link-button";
import type { ReactNode } from "react";
import { CalendarX, CircleAlert, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";

function State({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <span className="text-muted-foreground [&_svg]:size-7">{icon}</span>
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-md text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <State icon={<Inbox aria-hidden="true" />} title={title}>
      {children}
    </State>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert">
      <State
        icon={<CircleAlert aria-hidden="true" className="text-critical" />}
        title="This could not be loaded"
      >
        <p>{message}</p>
        {onRetry && (
          <Button variant="outline" className="mt-3" onClick={onRetry}>
            Try again
          </Button>
        )}
      </State>
    </div>
  );
}

/** Shown when the URL carries filters that do not validate. */
export function InvalidFilters({ message, resetHref }: { message: string; resetHref: string }) {
  return (
    <div role="alert" className="rounded-lg border bg-card">
      <State icon={<CalendarX aria-hidden="true" />} title="These filters are not valid">
        <p>{message}</p>
        <LinkButton variant="outline" className="mt-3" href={resetHref}>
          Reset filters
        </LinkButton>
      </State>
    </div>
  );
}

export function NoPeriodData({ label }: { label: string }) {
  return (
    <div className="rounded-lg border bg-card">
      <EmptyState title={`No production data for ${label}`}>
        Choose an earlier period in the date filter above.
      </EmptyState>
    </div>
  );
}
