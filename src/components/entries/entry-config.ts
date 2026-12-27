/** What each entry form asks for, and how its records are listed. The rules live in ENTRY_SCHEMAS. */
import { formatDay } from "@/lib/date-filters";
import { formatInteger } from "@/lib/format";
import { SHIFT_LABELS, type Shift } from "@/lib/planning";
import {
  DISPATCH_STATUSES,
  DOWNTIME_REASONS,
  EQUIPMENT_STATUSES,
  REJECTION_REASONS,
} from "@/lib/validations/entries";
import type { AuditEntity } from "@/types/audit";
import type { EntryRecord } from "@/types/entry";
import type { Domain } from "@/types/operations";

export interface EntryField {
  name: string;
  label: string;
  type: "number" | "text" | "date" | "select" | "checks" | "textarea";
  options?: { value: string; label: string }[];
  hint?: string;
  /** The field may be left empty. */
  isOptional?: boolean;
}

type Values = EntryRecord["values"];

interface EntryConfig {
  title: string;
  description: string;
  submitLabel: string;
  entity: AuditEntity;
  /** Asked only when the record is created. Date, product and shift are handled by the form. */
  identity: EntryField[];
  fields: EntryField[];
  columns: { header: string; numeric?: boolean; cell: (values: Values) => string }[];
}

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));
const number = (name: string, label: string, hint?: string): EntryField => ({
  name,
  label,
  hint,
  type: "number",
});
const remarks: EntryField = { name: "remarks", label: "Remarks", type: "textarea", isOptional: true };

const count = (header: string, name: string) => ({
  header,
  numeric: true,
  cell: (values: Values) => formatInteger(values[name] as number),
});
const label = (header: string, name: string, labels: Record<string, string>) => ({
  header,
  cell: (values: Values) => labels[values[name] as string] ?? "—",
});
const date = (header: string, name: string) => ({
  header,
  cell: (values: Values) => (values[name] ? formatDay(values[name] as string) : "—"),
});

export const ENTRY_CONFIG: Record<Domain, EntryConfig> = {
  production: {
    title: "Production",
    description: "Report output for the full day or shift by shift, against the target set by management.",
    submitLabel: "Submit production",
    entity: "PRODUCTION",
    identity: [],
    fields: [
      number("actualQuantity", "Actual quantity", "All units built, including defective ones"),
      number("defectiveQuantity", "Defective quantity"),
      remarks,
    ],
    columns: [
      { header: "Shift", cell: (values) => SHIFT_LABELS[values.shift as Shift] },
      count("Planned", "plannedQuantity"),
      count("Actual", "actualQuantity"),
      count("Defective", "defectiveQuantity"),
    ],
  },
  equipment: {
    title: "Equipment",
    description: "One record per day, in machine minutes added up over all machines.",
    submitLabel: "Submit equipment record",
    entity: "EQUIPMENT",
    identity: [],
    fields: [
      number("availableMinutes", "Available time (min)"),
      number("operatingMinutes", "Operating time (min)"),
      number("downtimeMinutes", "Downtime (min)"),
      {
        name: "downtimeReason",
        label: "Downtime reason",
        type: "select",
        options: options(DOWNTIME_REASONS),
        hint: "Needed when there was downtime",
        isOptional: true,
      },
      {
        name: "equipmentStatus",
        label: "Equipment status",
        type: "select",
        options: options(EQUIPMENT_STATUSES),
      },
      remarks,
    ],
    columns: [
      count("Available min", "availableMinutes"),
      count("Operating min", "operatingMinutes"),
      count("Downtime min", "downtimeMinutes"),
      label("Reason", "downtimeReason", DOWNTIME_REASONS),
      label("Status", "equipmentStatus", EQUIPMENT_STATUSES),
    ],
  },
  deliveries: {
    title: "Deliveries",
    description: "Record each order once, then update it when it is dispatched and delivered.",
    submitLabel: "Add order",
    entity: "DELIVERY",
    identity: [{ name: "orderId", label: "Order ID", type: "text", hint: "Letters, digits and hyphens" }],
    fields: [
      { name: "customerName", label: "Customer", type: "text" },
      number("orderedQuantity", "Ordered quantity"),
      { name: "orderDate", label: "Order date", type: "date" },
      { name: "expectedDate", label: "Expected delivery date", type: "date" },
      {
        name: "dispatchStatus",
        label: "Dispatch status",
        type: "select",
        options: options(DISPATCH_STATUSES),
      },
      {
        name: "actualDate",
        label: "Actual delivery date",
        type: "date",
        hint: "Only once delivered",
        isOptional: true,
      },
      remarks,
    ],
    columns: [
      { header: "Customer", cell: (values) => String(values.customerName) },
      count("Quantity", "orderedQuantity"),
      date("Expected", "expectedDate"),
      {
        header: "Status",
        cell: (values) =>
          values.actualDate
            ? `Delivered ${formatDay(values.actualDate as string, "d MMM")}`
            : DISPATCH_STATUSES[values.dispatchStatus as keyof typeof DISPATCH_STATUSES],
      },
    ],
  },
  quality: {
    title: "Quality",
    description: "One inspection record per product and day.",
    submitLabel: "Submit inspection",
    entity: "QUALITY",
    identity: [],
    fields: [
      number("totalInspected", "Total inspected"),
      number("passedFirstTime", "Accepted first time"),
      number("defectiveUnits", "Defective units"),
      number("reworkedUnits", "Reworked units"),
      {
        name: "rejectionReasons",
        label: "Rejection reasons",
        type: "checks",
        options: options(REJECTION_REASONS),
        hint: "Needed when there are defective units",
        isOptional: true,
      },
      remarks,
    ],
    columns: [
      count("Inspected", "totalInspected"),
      count("First pass", "passedFirstTime"),
      count("Defective", "defectiveUnits"),
      count("Reworked", "reworkedUnits"),
    ],
  },
  inventory: {
    title: "Inventory",
    description: "One stock count per product and day. Closing stock is calculated for you.",
    submitLabel: "Submit stock count",
    entity: "INVENTORY",
    identity: [],
    fields: [
      number("openingQuantity", "Opening stock"),
      number("receivedQuantity", "Received"),
      number("issuedQuantity", "Issued"),
      number("damagedQuantity", "Damaged"),
      remarks,
    ],
    columns: [
      count("Opening", "openingQuantity"),
      count("Received", "receivedQuantity"),
      count("Issued", "issuedQuantity"),
      count("Damaged", "damagedQuantity"),
      count("Closing", "closingQuantity"),
    ],
  },
};

export type Draft = Record<string, string | string[]>;

export const toDraft = (fields: EntryField[], values: Values = {}): Draft =>
  Object.fromEntries(
    fields.map(({ name, type }) => {
      const value = values[name];
      if (type === "checks") return [name, (value as string[] | undefined) ?? []];
      return [name, value === null || value === undefined ? "" : String(value)];
    }),
  );

/** Empty numbers become undefined, so that the schema reports them as missing and not as 0. */
export const fromDraft = (fields: EntryField[], draft: Draft): Record<string, unknown> =>
  Object.fromEntries(
    fields.map(({ name, type }) => {
      const value = draft[name];
      if (type !== "number") return [name, value];
      return [name, value === "" || value === undefined ? undefined : Number(value)];
    }),
  );
