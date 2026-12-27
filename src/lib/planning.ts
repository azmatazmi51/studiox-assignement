/** Splits targets into days and shifts, and decides how long a record stays open. Pure. */
import { addToDay, countDays } from "@/lib/date-filters";
import type { Role } from "@/lib/permissions";
import type { Day } from "@/types/reporting";

export const SHIFTS = ["MORNING", "AFTERNOON", "NIGHT"] as const;
export const REPORTING_SHIFTS = ["FULL_DAY", ...SHIFTS] as const;
export type Shift = (typeof REPORTING_SHIFTS)[number];

export const SHIFT_LABELS: Record<Shift, string> = {
  FULL_DAY: "Full day",
  MORNING: "Morning shift",
  AFTERNOON: "Afternoon shift",
  NIGHT: "Night shift",
};

/** Part `index` of `parts` equal whole-number parts that add up to `quantity` exactly. */
export const sharePart = (quantity: number, index: number, parts: number): number =>
  Math.round((quantity * (index + 1)) / parts) - Math.round((quantity * index) / parts);

export function dayTarget(day: Day, monthly: number | null, daily: number | null): number {
  if (daily !== null) return daily;
  if (monthly === null) return 0;
  const [year, month, date] = day.split("-").map(Number);
  return sharePart(monthly, date - 1, new Date(year, month, 0).getDate());
}

export const shiftTarget = (target: number, shift: Shift): number =>
  shift === "FULL_DAY" ? target : sharePart(target, SHIFTS.indexOf(shift), SHIFTS.length);

/** Shifts that can still be reported, given the ones already on record. */
export function openShifts(submitted: readonly Shift[]): Shift[] {
  if (submitted.includes("FULL_DAY")) return [];
  const open = SHIFTS.filter((shift) => !submitted.includes(shift));
  return submitted.length === 0 ? ["FULL_DAY", ...open] : open;
}

/** How far back a factory can enter or correct data. */
export const ENTRY_WINDOW_DAYS = 31;
/** After this many days a correction needs the factory manager. */
export const CORRECTION_WINDOW_DAYS = 3;

export const firstEntryDay = (today: Day): Day => addToDay(today, -ENTRY_WINDOW_DAYS);

export function correctionRefusal(role: Role, day: Day, today: Day): string | null {
  if (day < firstEntryDay(today)) {
    return `Records older than ${ENTRY_WINDOW_DAYS} days are closed.`;
  }
  const age = day > today ? 0 : countDays({ start: day, end: today }) - 1;
  if (age > CORRECTION_WINDOW_DAYS && role !== "FACTORY_MANAGER") {
    return `Only the factory manager can correct records older than ${CORRECTION_WINDOW_DAYS} days.`;
  }
  return null;
}
