"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Field, SelectControl, fieldErrors } from "@/components/shared/field";
import { ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useEntryMutation, useEntryPlan } from "@/hooks/use-entries";
import { ApiError } from "@/lib/api-client";
import { formatDay } from "@/lib/date-filters";
import { formatInteger } from "@/lib/format";
import { SHIFT_LABELS, openShifts, shiftTarget, type Shift } from "@/lib/planning";
import { ENTRY_SCHEMAS, closingStock } from "@/lib/validations/entries";
import type { EntryPlan } from "@/types/factory-portal";
import type { Domain } from "@/types/operations";
import type { ProductPlan } from "@/types/submission";
import { ENTRY_CONFIG, fromDraft, toDraft, type Draft } from "./entry-config";
import { EntryFields } from "./entry-fields";

/** Calculated closing stock, or null while the numbers are incomplete. */
export function closingPreview(draft: Draft): number | null {
  const names = ["openingQuantity", "receivedQuantity", "issuedQuantity", "damagedQuantity"] as const;
  if (names.some((name) => !draft[name])) return null;
  return closingStock({
    openingQuantity: Number(draft.openingQuantity),
    receivedQuantity: Number(draft.receivedQuantity),
    issuedQuantity: Number(draft.issuedQuantity),
    damagedQuantity: Number(draft.damagedQuantity),
  });
}

function productState(domain: Domain, product: ProductPlan): "open" | "done" {
  if (domain === "production") return openShifts(product.shifts).length > 0 ? "open" : "done";
  if (domain === "quality") return product.hasQuality ? "done" : "open";
  return product.hasInventory ? "done" : "open";
}

function ReadOnly({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <p className="mb-1.5 text-sm leading-none font-medium">{label}</p>
      <p className="flex h-8 items-center rounded-lg bg-muted px-2.5 text-sm tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function EntryForm({
  domain,
  factoryId,
  date,
  onDateChange,
}: {
  domain: Domain;
  factoryId: string;
  date: string;
  onDateChange: (date: string) => void;
}) {
  const plan = useEntryPlan(factoryId, date);
  if (plan.isError) return <ErrorState message={plan.error.message} onRetry={() => plan.refetch()} />;
  if (!plan.data) {
    return (
      <div role="status" aria-label="Loading form" className="space-y-3 p-4">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-12" />
        ))}
      </div>
    );
  }
  return (
    <LoadedForm
      domain={domain}
      factoryId={factoryId}
      date={date}
      onDateChange={onDateChange}
      entryPlan={plan.data}
      isStale={plan.isPlaceholderData}
    />
  );
}

function LoadedForm({
  domain,
  factoryId,
  date,
  onDateChange,
  entryPlan,
  isStale,
}: {
  domain: Domain;
  factoryId: string;
  date: string;
  onDateChange: (date: string) => void;
  entryPlan: EntryPlan;
  isStale: boolean;
}) {
  const { identity, fields, submitLabel } = ENTRY_CONFIG[domain];
  const all = [...identity, ...fields];
  const { plan, today, firstDay, activeMachines } = entryPlan;
  const [draft, setDraft] = useState<Draft>(() => toDraft(all));
  const [productId, setProductId] = useState("");
  const [shift, setShift] = useState<Shift | "">("");
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});

  const isDaily = domain !== "deliveries";
  const hasProduct = domain === "production" || domain === "quality" || domain === "inventory";
  const products = plan?.products ?? [];
  const product = products.find((item) => item.productId === productId);
  const shifts = product ? openShifts(product.shifts) : [];
  const selectedShift = shift && shifts.includes(shift) ? shift : "";

  const reset = () => {
    setDraft(toDraft(all));
    setProductId("");
    setShift("");
    setLocalErrors({});
  };
  const submit = useEntryMutation(domain, `${ENTRY_CONFIG[domain].title} saved`, reset);
  const errors: Record<string, string> = {
    ...fieldErrors(submit.error instanceof ApiError ? submit.error.details : []),
    ...localErrors,
  };

  const pickProduct = (id: string) => {
    setProductId(id);
    const next = products.find((item) => item.productId === id);
    if (domain === "production" && next) {
      const open = openShifts(next.shifts);
      setShift(open.length === 1 ? open[0] : "");
    }
    // Suggestions from what is already on record; the user can change them.
    if (domain === "inventory" && next) {
      setDraft((current) => ({
        ...current,
        openingQuantity: String(next.previousClosing ?? ""),
        receivedQuantity: String(next.goodUnits),
        damagedQuantity: "0",
      }));
    }
    if (domain === "quality" && next && next.produced > 0) {
      setDraft((current) => ({ ...current, totalInspected: String(next.produced) }));
    }
  };

  const save = () => {
    const payload = {
      factoryId,
      ...(isDaily && { date }),
      ...(hasProduct && { productId: product ? productId : "" }),
      ...(domain === "production" && { shift: selectedShift || undefined }),
      ...fromDraft(all, draft),
    };
    const result = ENTRY_SCHEMAS[domain].create.safeParse(payload);
    if (!result.success) {
      setLocalErrors(
        fieldErrors(result.error.issues.map(({ path, message }) => ({ field: path.join("."), message }))),
      );
      return;
    }
    setLocalErrors({});
    submit.mutate({ method: "POST", body: payload });
  };

  const isDone =
    domain === "equipment"
      ? (plan?.hasEquipment ?? false)
      : hasProduct && products.length > 0 && products.every((item) => productState(domain, item) === "done");
  const closing = domain === "inventory" ? closingPreview(draft) : null;

  return (
    <form
      noValidate
      className="p-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        {isDaily && (
          <Field
            label="Date"
            error={errors.date}
            className={hasProduct ? undefined : "col-span-full sm:max-w-1/2"}
          >
            {(props) => (
              <Input
                {...props}
                type="date"
                min={firstDay}
                max={today}
                value={date}
                onChange={(event) => {
                  if (!event.target.value) return;
                  // Another day has its own targets and open shifts.
                  setProductId("");
                  setShift("");
                  onDateChange(event.target.value);
                }}
              />
            )}
          </Field>
        )}
        {isDaily && !isStale && isDone && (
          <p className="col-span-full rounded-md bg-success-soft px-3 py-2 text-sm text-success-ink">
            Everything is submitted for {formatDay(date)}. To change a figure, correct the record in the list.
          </p>
        )}
        {hasProduct && !isStale && products.length === 0 && (
          <p className="col-span-full rounded-md bg-warning-soft px-3 py-2 text-sm text-warning-ink">
            Management has not assigned targets for {formatDay(date)}, so there is nothing to report.
          </p>
        )}
        {hasProduct && products.length > 0 && !isDone && (
          <Field label="Product" error={errors.productId}>
            {(props) => (
              <SelectControl
                {...props}
                placeholder="Choose a product"
                options={products
                  .filter((item) => productState(domain, item) === "open")
                  .map((item) => ({ value: item.productId, label: item.name }))}
                value={product && productState(domain, product) === "open" ? productId : ""}
                onChange={pickProduct}
              />
            )}
          </Field>
        )}
        {domain === "production" && !isDone && products.length > 0 && (
          <>
            <Field
              label="Shift"
              error={errors.shift}
              hint={
                product && product.shifts.length > 0
                  ? `Already submitted: ${product.shifts.map((item) => SHIFT_LABELS[item]).join(", ")}`
                  : undefined
              }
            >
              {(props) => (
                <SelectControl
                  {...props}
                  placeholder={product ? "Choose a shift" : "Choose a product first"}
                  options={shifts.map((item) => ({ value: item, label: SHIFT_LABELS[item] }))}
                  value={selectedShift}
                  onChange={(next) => setShift(next as Shift)}
                />
              )}
            </Field>
            <ReadOnly
              label="Planned quantity"
              value={
                product && selectedShift ? formatInteger(shiftTarget(product.target, selectedShift)) : "—"
              }
              hint="Set by management"
            />
          </>
        )}
        {!(isDaily && isDone) && !(hasProduct && products.length === 0) && (
          <>
            <EntryFields
              fields={all.map((field) =>
                field.name === "availableMinutes"
                  ? {
                      ...field,
                      hint: `${activeMachines} machines, at most ${formatInteger(activeMachines * 1440)}`,
                    }
                  : field,
              )}
              draft={draft}
              errors={errors}
              onChange={(name, value) => setDraft((current) => ({ ...current, [name]: value }))}
            />
            {domain === "inventory" && (
              <ReadOnly label="Closing stock" value={formatInteger(closing)} hint="Calculated" />
            )}
          </>
        )}
      </div>
      {!(isDaily && isDone) && !(hasProduct && products.length === 0) && (
        <Button type="submit" size="lg" className="mt-5" disabled={submit.isPending || isStale}>
          {submit.isPending && <LoaderCircle className="animate-spin motion-reduce:animate-none" />}
          {submit.isPending ? "Saving…" : submitLabel}
        </Button>
      )}
    </form>
  );
}
