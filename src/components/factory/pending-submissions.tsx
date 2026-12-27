import Link from "next/link";
import { CircleCheck, CircleDashed } from "lucide-react";
import { toSearchParams } from "@/lib/api-client";
import { formatDay } from "@/lib/date-filters";
import { can, type Role } from "@/lib/permissions";
import type { FactoryDashboard } from "@/types/factory-portal";
import type { SubmissionItem } from "@/types/submission";

function Item({
  item,
  day,
  factoryCode,
  role,
}: {
  item: SubmissionItem;
  day: string;
  factoryCode: string;
  role: Role;
}) {
  const Icon = item.done ? CircleCheck : CircleDashed;
  const text = (
    <>
      <Icon
        className={item.done ? "size-4 shrink-0 text-success" : "size-4 shrink-0 text-muted-foreground"}
        role="img"
        aria-label={item.done ? "Submitted" : "Pending"}
      />
      {item.label}
    </>
  );
  if (item.done || !can(role, `submit:${item.domain}`)) {
    return <span className="flex items-center gap-2 py-1.5 text-sm text-muted-foreground">{text}</span>;
  }
  return (
    <Link
      href={`/factory/${item.domain}?${toSearchParams({ factoryId: factoryCode, date: day })}`}
      className="flex items-center gap-2 rounded py-1.5 text-sm text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {text}
    </Link>
  );
}

/** Today's checklist, and what is still missing from the days before. */
export function PendingSubmissions({ data, role }: { data: FactoryDashboard; role: Role }) {
  const items = data.today?.items ?? [];
  const pending = items.filter(({ done }) => !done).length;
  return (
    <section aria-label="Submissions" className="rounded-lg border bg-card p-4">
      <h2 className="text-base font-medium">Submissions for today</h2>
      <p className="text-sm text-muted-foreground">
        {items.length === 0
          ? "No production is planned for today."
          : pending === 0
            ? "Everything is submitted."
            : `${pending} of ${items.length} still pending`}
      </p>
      <ul className="mt-3">
        {items.map((item) => (
          <li key={item.label}>
            <Item item={item} day={data.day} factoryCode={data.factory.code} role={role} />
          </li>
        ))}
      </ul>
      {data.overdue.length > 0 && (
        <div className="mt-4 rounded-md bg-warning-soft p-3">
          <h3 className="text-sm font-medium text-warning-ink">Missing from earlier days</h3>
          {data.overdue.map(({ day, items: missing }) => (
            <div key={day} className="mt-2">
              <p className="text-xs font-medium text-warning-ink">{formatDay(day)}</p>
              <ul>
                {missing.map((item) => (
                  <li key={item.label}>
                    <Item item={item} day={day} factoryCode={data.factory.code} role={role} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
