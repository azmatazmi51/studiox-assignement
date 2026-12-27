"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, X } from "lucide-react";
import { toast } from "sonner";
import { Field, SelectControl } from "@/components/shared/field";
import { PageHeader } from "@/components/shared/page-header";
import { ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError, api } from "@/lib/api-client";
import { formatDay } from "@/lib/date-filters";
import { formatInteger, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TargetPlan, TargetProduct } from "@/types/target";

const messageOf = (error: Error) =>
  error instanceof ApiError ? (error.details[0]?.message ?? error.message) : error.message;

function useTargetMutation<V, T>(run: (variables: V) => Promise<T>, message: (result: T) => string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: run,
    onSuccess: (result) => toast.success(message(result)),
    onError: (error) => toast.error(messageOf(error)),
    onSettled: () => {
      router.refresh();
      return queryClient.invalidateQueries();
    },
  });
}

export function TargetsView({ initialMonth }: { initialMonth: string }) {
  const [month, setMonth] = useState(initialMonth);
  const [factoryId, setFactoryId] = useState<string>();
  const query = { month, factoryId };
  const { data, isError, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["targets", query],
    queryFn: ({ signal }) => api<TargetPlan>("targets", { query, signal }),
    placeholderData: keepPreviousData,
  });
  const copy = useTargetMutation(
    () => api<{ created: number }>("targets/copy", { method: "POST", body: { month } }),
    ({ created }) =>
      created === 0 ? "Every target was already set" : `${created} targets copied from the month before`,
  );

  return (
    <>
      <PageHeader
        title="Production Targets"
        description="Monthly targets are spread evenly over the days. A daily target replaces that day's share; 0 marks a day without production."
      >
        <Input
          type="month"
          aria-label="Month"
          className="w-44 bg-card"
          value={month}
          onChange={(event) => event.target.value && setMonth(event.target.value)}
        />
        <Button
          variant="outline"
          disabled={!data?.isEditable || copy.isPending}
          onClick={() => copy.mutate(undefined)}
        >
          <Copy /> Copy last month
        </Button>
      </PageHeader>
      {isError ? (
        <div className="rounded-lg border bg-card">
          <ErrorState message={error.message} onRetry={() => refetch()} />
        </div>
      ) : !data ? (
        <Skeleton className="h-96 bg-border/70" />
      ) : (
        <div
          className={cn("grid items-start gap-4 xl:grid-cols-[22rem_1fr]", isPlaceholderData && "opacity-60")}
        >
          <FactoryList data={data} onSelect={setFactoryId} />
          <FactoryTargets key={`${data.factoryId}:${data.month}`} data={data} />
        </div>
      )}
    </>
  );
}

function FactoryList({ data, onSelect }: { data: TargetPlan; onSelect: (id: string) => void }) {
  return (
    <section aria-label="Factories" className="rounded-lg border bg-card">
      <h2 className="p-4 text-base font-medium">Factories</h2>
      <ul className="divide-y border-t">
        {data.factories.map((factory) => {
          const isSelected = factory.id === data.factoryId;
          return (
            <li key={factory.id}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(factory.id)}
                className={cn(
                  "w-full px-4 py-2.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted",
                  isSelected && "bg-primary/10",
                )}
              >
                <span className={cn("block", isSelected && "font-medium")}>{factory.name}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {factory.total === 0
                    ? "No targets yet"
                    : `${formatInteger(factory.total)} units, ${formatPercent((factory.total / factory.monthlyCapacity) * 100)} of capacity`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function FactoryTargets({ data }: { data: TargetPlan }) {
  const factory = data.factories.find(({ id }) => id === data.factoryId)!;
  // Products the plant builds come first; the rest can still be assigned.
  const products = [...data.products].sort((a, b) => Number(b.monthly !== null) - Number(a.monthly !== null));
  return (
    <div className="min-w-0 space-y-4">
      <section aria-label="Monthly targets" className="rounded-lg border bg-card">
        <div className="p-4">
          <h2 className="text-base font-medium">Monthly targets, {factory.name}</h2>
          <p className="text-sm text-muted-foreground">
            {data.isEditable
              ? `Capacity ${formatInteger(factory.monthlyCapacity)} units, ${formatInteger(Math.max(0, factory.monthlyCapacity - factory.total))} still free`
              : "This month is closed. Its targets can no longer change."}
          </p>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="pl-4">Product</TableHead>
              <TableHead className="text-right">Built</TableHead>
              <TableHead className="w-72 pr-4">Monthly target</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((product) => (
              <TableRow key={product.productId}>
                <TableCell className="pl-4">
                  <span className="block">{product.name}</span>
                  <span className="block text-xs text-muted-foreground">{product.sku}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatInteger(product.actual)}</TableCell>
                <TableCell className="pr-4">
                  <MonthlyTarget key={product.monthly} data={data} product={product} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <DailyTargets
        data={data}
        products={products.filter(({ monthly, daily }) => monthly !== null || daily.length > 0)}
      />
    </div>
  );
}

const setTarget = (body: {
  factoryId: string;
  productId: string;
  period: string;
  date: string;
  quantity: number;
}) => api("targets", { method: "PUT", body });

function MonthlyTarget({ data, product }: { data: TargetPlan; product: TargetProduct }) {
  const saved = product.monthly === null ? "" : String(product.monthly);
  const [value, setValue] = useState(saved);
  const save = useTargetMutation(setTarget, () => `Target for ${product.name} saved`);
  if (!data.isEditable) return <span className="tabular-nums">{formatInteger(product.monthly)}</span>;
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({
          factoryId: data.factoryId,
          productId: product.productId,
          period: "MONTHLY",
          date: `${data.month}-01`,
          quantity: Number(value),
        });
      }}
    >
      <Input
        type="number"
        min={0}
        step={1}
        required
        placeholder="Not assigned"
        aria-label={`Monthly target for ${product.name}`}
        className="w-36"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      {value !== saved && value !== "" && (
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      )}
    </form>
  );
}

function DailyTargets({ data, products }: { data: TargetPlan; products: TargetProduct[] }) {
  const lastDay = new Date(
    Date.UTC(Number(data.month.slice(0, 4)), Number(data.month.slice(5)), 0),
  ).getUTCDate();
  const isCurrent = data.today.startsWith(data.month);
  const [productId, setProductId] = useState("");
  const [date, setDate] = useState(isCurrent ? data.today : `${data.month}-01`);
  const [quantity, setQuantity] = useState("");
  const save = useTargetMutation(setTarget, () => "Daily target saved");
  const remove = useTargetMutation(
    (body: { factoryId: string; productId: string; date: string }) =>
      api("targets", { method: "DELETE", body }),
    () => "Daily target removed",
  );
  const daily = products
    .flatMap((product) => product.daily.map((target) => ({ ...target, product })))
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <section aria-label="Daily targets" className="rounded-lg border bg-card p-4">
      <h2 className="text-base font-medium">Daily targets</h2>
      <p className="text-sm text-muted-foreground">Exceptions such as holidays or rush orders</p>
      {data.isEditable && products.length > 0 && (
        <form
          className="mt-4 grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (!productId) {
              toast.error("Choose a product.");
              return;
            }
            save.mutate(
              { factoryId: data.factoryId, productId, period: "DAILY", date, quantity: Number(quantity) },
              { onSuccess: () => setQuantity("") },
            );
          }}
        >
          <Field label="Product">
            {(props) => (
              <SelectControl
                {...props}
                placeholder="Choose a product"
                options={products.map((product) => ({ value: product.productId, label: product.name }))}
                value={productId}
                onChange={setProductId}
              />
            )}
          </Field>
          <Field label="Date">
            {(props) => (
              <Input
                {...props}
                type="date"
                required
                min={`${data.month}-01`}
                max={`${data.month}-${lastDay}`}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            )}
          </Field>
          <Field label="Units">
            {(props) => (
              <Input
                {...props}
                type="number"
                min={0}
                step={1}
                required
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
            )}
          </Field>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Set target"}
          </Button>
        </form>
      )}
      {daily.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No daily targets in this month.</p>
      ) : (
        <ul className="mt-4 divide-y border-t">
          {daily.map(({ date: day, quantity: units, product }) => (
            <li
              key={`${product.productId}:${day}`}
              className="flex items-center justify-between gap-3 py-2 text-sm"
            >
              <span>
                {formatDay(day)}, {product.name}
              </span>
              <span className="flex items-center gap-2 tabular-nums">
                {units === 0 ? "No production" : `${formatInteger(units)} units`}
                {data.isEditable && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove daily target of ${product.name} for ${formatDay(day)}`}
                    title="Remove"
                    disabled={remove.isPending}
                    onClick={() =>
                      remove.mutate({ factoryId: data.factoryId, productId: product.productId, date: day })
                    }
                  >
                    <X />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
