import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/date-filters";
import { formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DaySubmissions } from "@/types/submission";

/** What each plant has reported today. A plant without records is "not reported", never "0 units". */
export function TodaySubmissions({
  day,
  factories,
  className,
}: {
  day: string;
  factories: DaySubmissions[];
  className?: string;
}) {
  const complete = factories.filter(({ items }) => items.every(({ done }) => done)).length;
  const started = factories.filter(({ items }) => items.some((item) => item.done || item.started)).length;
  return (
    <section aria-label="Submissions today" className={cn("rounded-lg border bg-card", className)}>
      <div className="p-4">
        <h2 className="text-base font-medium">Submissions for {formatDay(day)}</h2>
        <p className="text-sm text-muted-foreground">
          {started} of {factories.length} factories have started, {complete} are complete
        </p>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/60 hover:bg-muted/60">
            <TableHead className="pl-4">Factory</TableHead>
            <TableHead className="text-right">Produced</TableHead>
            <TableHead className="text-right">Target</TableHead>
            <TableHead className="w-48 pr-4">Records</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {factories.map((factory) => {
            const done = factory.items.filter((item) => item.done).length;
            const total = factory.items.length;
            const hasProduction = factory.products.some(({ shifts }) => shifts.length > 0);
            return (
              <TableRow key={factory.factoryId}>
                <TableCell className="pl-4">
                  <Link
                    href={`/management/factories/${factory.factoryCode}`}
                    className="rounded outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {factory.factoryName}
                  </Link>
                </TableCell>
                <TableCell
                  className={cn("text-right tabular-nums", !hasProduction && "text-muted-foreground")}
                >
                  {hasProduction ? formatInteger(factory.produced) : "Not reported"}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatInteger(factory.target)}</TableCell>
                <TableCell className="pr-4">
                  {total === 0 ? (
                    <span className="text-muted-foreground">No production planned</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full bg-chart-1"
                          style={{ width: `${(done / total) * 100}%` }}
                        />
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {done} of {total}
                      </span>
                    </span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}
