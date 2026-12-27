/** Rules for submitted records. The forms and the API validate with the same schemas. */
import { z } from "zod";
import { REPORTING_SHIFTS } from "@/lib/planning";
import { day, identifier, optional } from "./query";

export const DOWNTIME_REASONS = {
  BREAKDOWN: "Breakdown",
  CHANGEOVER: "Changeover",
  PLANNED_MAINTENANCE: "Planned maintenance",
  MATERIAL_SHORTAGE: "Material shortage",
  LABOUR_SHORTAGE: "Labour shortage",
  POWER_OUTAGE: "Power outage",
  OTHER: "Other",
} as const;
export const EQUIPMENT_STATUSES = {
  RUNNING: "Running",
  PARTIAL: "Partly running",
  BREAKDOWN: "Breakdown",
  MAINTENANCE: "Maintenance",
} as const;
export const DISPATCH_STATUSES = {
  PENDING: "Pending",
  DISPATCHED: "Dispatched",
  DELIVERED: "Delivered",
} as const;
export const REJECTION_REASONS = {
  SOLDERING: "Soldering",
  COMPONENT_FAILURE: "Component failure",
  DIMENSIONAL: "Dimensional",
  COSMETIC: "Cosmetic",
  FUNCTIONAL_TEST: "Functional test",
  PACKAGING: "Packaging",
  OTHER: "Other",
} as const;

const keys = <K extends string>(labels: Record<K, string>) => Object.keys(labels) as [K, ...K[]];

const quantity = z
  .number({ error: "Enter a number." })
  .int("Use a whole number.")
  .min(0, "Must be 0 or more.")
  .max(100_000_000, "This number is too large.");
const remarks = optional(z.string().trim().max(500, "Use at most 500 characters."));
const choose = (message: string) => ({ error: message });
const reason = z
  .string({ error: "Give a reason." })
  .trim()
  .min(5, "Give a reason of at least 5 characters.")
  .max(500, "Use at most 500 characters.");
const version = z.number().int().min(1);
const product = z.string({ error: "Choose a product." }).trim().min(1, "Choose a product.").max(64);

type Check<T> = (value: T, issue: (field: keyof T & string, message: string) => void) => void;

/** Builds the create and correct schemas of a record from its identity, values and cross-field rules. */
function entry<I extends z.ZodRawShape, V extends z.ZodRawShape>(
  identity: I,
  values: V,
  check: Check<z.output<z.ZodObject<V>>>,
) {
  const refine = (value: object, ctx: z.RefinementCtx) =>
    check(value as z.output<z.ZodObject<V>>, (field, message) =>
      ctx.addIssue({ code: "custom", path: [field], message }),
    );
  return {
    create: z.object({ factoryId: optional(identifier), ...identity, ...values }).superRefine(refine),
    correct: z.object({ version, reason: optional(reason), ...values }).superRefine(refine),
  };
}

export const ENTRY_SCHEMAS = {
  production: entry(
    { date: day, productId: product, shift: z.enum(REPORTING_SHIFTS, choose("Choose a shift.")) },
    { actualQuantity: quantity, defectiveQuantity: quantity, remarks },
    ({ actualQuantity, defectiveQuantity }, issue) => {
      if (defectiveQuantity > actualQuantity) {
        issue("defectiveQuantity", "Cannot be more than the actual quantity.");
      }
    },
  ),
  equipment: entry(
    { date: day },
    {
      availableMinutes: quantity.min(1, "Must be more than 0."),
      operatingMinutes: quantity,
      downtimeMinutes: quantity,
      downtimeReason: optional(z.enum(keys(DOWNTIME_REASONS))),
      equipmentStatus: z.enum(keys(EQUIPMENT_STATUSES), choose("Choose a status.")),
      remarks,
    },
    ({ availableMinutes, operatingMinutes, downtimeMinutes, downtimeReason }, issue) => {
      if (operatingMinutes + downtimeMinutes > availableMinutes) {
        issue("operatingMinutes", "Operating time plus downtime cannot be more than the available time.");
      }
      if (downtimeMinutes > 0 && !downtimeReason)
        issue("downtimeReason", "Choose a reason for the downtime.");
    },
  ),
  deliveries: entry(
    {
      orderId: z
        .string({ error: "Enter an order ID." })
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9][A-Z0-9-]{2,31}$/, "Use 3 to 32 letters, digits or hyphens."),
    },
    {
      customerName: z
        .string({ error: "Enter a customer." })
        .trim()
        .min(2, "Enter a customer.")
        .max(120, "Use at most 120 characters."),
      orderedQuantity: quantity.min(1, "Must be more than 0."),
      orderDate: day,
      expectedDate: day,
      dispatchStatus: z.enum(keys(DISPATCH_STATUSES), choose("Choose a status.")),
      actualDate: optional(day),
      remarks,
    },
    ({ orderDate, expectedDate, dispatchStatus, actualDate }, issue) => {
      if (expectedDate < orderDate) issue("expectedDate", "Cannot be before the order date.");
      if (dispatchStatus === "DELIVERED" && !actualDate) issue("actualDate", "Enter the delivery date.");
      if (dispatchStatus !== "DELIVERED" && actualDate) {
        issue("actualDate", "Set the status to Delivered, or clear this date.");
      }
      if (actualDate && actualDate < orderDate) issue("actualDate", "Cannot be before the order date.");
    },
  ),
  quality: entry(
    { date: day, productId: product },
    {
      totalInspected: quantity.min(1, "Must be more than 0."),
      passedFirstTime: quantity,
      defectiveUnits: quantity,
      reworkedUnits: quantity,
      rejectionReasons: z
        .array(z.enum(keys(REJECTION_REASONS)))
        .max(7)
        .default([]),
      remarks,
    },
    ({ totalInspected, passedFirstTime, defectiveUnits, reworkedUnits, rejectionReasons }, issue) => {
      if (passedFirstTime + defectiveUnits + reworkedUnits > totalInspected) {
        issue(
          "passedFirstTime",
          "Accepted, defective and reworked units add up to more than were inspected.",
        );
      }
      if (defectiveUnits > 0 && rejectionReasons.length === 0) {
        issue("rejectionReasons", "Choose at least one reason for the defective units.");
      }
    },
  ),
  inventory: entry(
    { date: day, productId: product },
    {
      openingQuantity: quantity,
      receivedQuantity: quantity,
      issuedQuantity: quantity,
      damagedQuantity: quantity,
      remarks,
    },
    (value, issue) => {
      if (closingStock(value) < 0)
        issue("issuedQuantity", "Issued and damaged stock exceed what was on hand.");
    },
  ),
};

export const closingStock = (value: {
  openingQuantity: number;
  receivedQuantity: number;
  issuedQuantity: number;
  damagedQuantity: number;
}) => value.openingQuantity + value.receivedQuantity - value.issuedQuantity - value.damagedQuantity;

export const voidSchema = z.object({ version, reason });
