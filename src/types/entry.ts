import type { z } from "zod";
import type { ENTRY_SCHEMAS } from "@/lib/validations/entries";
import type { HealthStatus } from "./metrics";
import type { Domain } from "./operations";

export type EntryInput<D extends Domain> = z.output<(typeof ENTRY_SCHEMAS)[D]["create"]>;
export type CorrectionInput<D extends Domain> = z.output<(typeof ENTRY_SCHEMAS)[D]["correct"]>;

/** A submitted record as the factory portal lists and edits it. */
export interface EntryRecord {
  id: string;
  factoryId: string;
  /** Day the figures belong to; for an order, its delivery date once delivered. */
  day: string;
  title: string;
  /** Values under the same names as the form fields. */
  values: Record<string, string | number | string[] | null>;
  version: number;
  submittedBy: string | null;
  updatedAt: string;
  /** Why the current user cannot change it, or null when they can. */
  locked: string | null;
}

export interface EntryResult {
  record: EntryRecord | null;
  /** The factory's month after the change. */
  month: {
    label: string;
    actual: number;
    target: number;
    achievement: number | null;
    status: HealthStatus;
  };
}
