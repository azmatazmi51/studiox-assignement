import { formatInteger } from "@/lib/format";
import { formatTimestamp } from "@/lib/format";
import type { AuditAction, AuditEntity, AuditItem } from "@/types/audit";

export const ENTITY_LABELS: Record<AuditEntity, string> = {
  PRODUCTION: "Production",
  EQUIPMENT: "Equipment",
  DELIVERY: "Delivery",
  QUALITY: "Quality",
  INVENTORY: "Inventory",
  TARGET: "Target",
  ALERT: "Alert",
  THRESHOLD: "Alert limits",
  USER: "User",
};

const ACTIONS: Record<AuditAction, string> = {
  CREATE: "added",
  UPDATE: "updated",
  CORRECT: "corrected",
  VOID: "voided",
  ACKNOWLEDGE: "acknowledged",
  RESOLVE: "resolved",
};

type Value = NonNullable<AuditItem["newValues"]>[string] | undefined;

/** "actualQuantity" reads "Actual quantity". */
const humanize = (key: string) =>
  key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/^./, (first) => first.toUpperCase());

function show(value: Value): string {
  if (value === null || value === undefined || value === "") return "empty";
  if (typeof value === "number") return formatInteger(value);
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (Array.isArray(value)) return value.length ? value.map(show).join(", ") : "none";
  return /^[A-Z][A-Z_]+$/.test(value) ? humanize(value.toLowerCase()) : value;
}

const HIDDEN = new Set(["record", "productId"]);

function changes({ previousValues, newValues }: AuditItem) {
  const keys = new Set([...Object.keys(previousValues ?? {}), ...Object.keys(newValues ?? {})]);
  return [...keys]
    .filter((key) => !HIDDEN.has(key))
    .map((key) => ({ key, before: previousValues?.[key], after: newValues?.[key] }))
    .filter(({ before, after }) =>
      previousValues && newValues
        ? JSON.stringify(before) !== JSON.stringify(after)
        : ![null, undefined, ""].includes((before ?? after) as string),
    );
}

/** Who changed what, with the values before and after. */
export function AuditList({
  items,
  timeZone,
  compact = false,
}: {
  items: AuditItem[];
  timeZone: string;
  compact?: boolean;
}) {
  return (
    <ol className="divide-y">
      {items.map((item) => (
        <li key={item.id} className="px-4 py-3 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <p>
              <span className="font-medium">{item.user}</span> {ACTIONS[item.action]}{" "}
              {ENTITY_LABELS[item.entityType].toLowerCase()}
              {(item.newValues ?? item.previousValues)?.record && (
                <> {show((item.newValues ?? item.previousValues)?.record)}</>
              )}
            </p>
            <time dateTime={item.at} className="text-xs text-muted-foreground">
              {formatTimestamp(item.at, timeZone)}
            </time>
          </div>
          {item.factory && <p className="text-xs text-muted-foreground">{item.factory}</p>}
          {item.reason && <p className="mt-1">Reason: {item.reason}</p>}
          {!compact && (
            <dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-xs">
              {changes(item).map(({ key, before, after }) => (
                <div key={key} className="flex gap-1.5">
                  <dt className="text-muted-foreground">{humanize(key)}</dt>
                  <dd className="tabular-nums">
                    {item.previousValues && item.newValues ? (
                      <>
                        <del className="text-muted-foreground">{show(before)}</del>
                        <span className="sr-only"> changed to</span>{" "}
                        <ins className="font-medium no-underline">{show(after)}</ins>
                      </>
                    ) : (
                      show(after ?? before)
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ol>
  );
}
