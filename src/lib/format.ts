/** Display formatting. Numbers arrive from the API already calculated. */
const LOCALE = "en-US";
export const EMPTY_VALUE = "—";

const integer = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 });
const oneDecimal = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const rupees = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "INR",
  currencyDisplay: "narrowSymbol",
  notation: "compact",
  maximumFractionDigits: 1,
});

export type ValueUnit = "units" | "percent" | "days" | "records";

export const formatInteger = (value: number | null) => (value === null ? EMPTY_VALUE : integer.format(value));
export const formatCompact = (value: number) => compact.format(value);
export const formatCurrency = (value: number | null) => (value === null ? EMPTY_VALUE : rupees.format(value));
export const formatPercent = (value: number | null) =>
  value === null ? EMPTY_VALUE : `${oneDecimal.format(value)}%`;

export function formatValue(value: number | null, unit: ValueUnit): string {
  if (value === null) return EMPTY_VALUE;
  if (unit === "percent") return formatPercent(value);
  return unit === "days" ? `${oneDecimal.format(value)} days` : integer.format(value);
}

/** Signed difference: "+1.6 pp", "−4,447 units", "−0.2 days". */
export function formatDifference(value: number, unit: ValueUnit): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const magnitude = Math.abs(value);
  if (unit === "units") return `${sign}${integer.format(magnitude)} units`;
  return `${sign}${oneDecimal.format(magnitude)} ${unit === "percent" ? "pp" : "days"}`;
}

export function formatChange(change: number): string {
  const value = Math.round(change * 10) / 10; // so −0.04 reads "0.0%", not "−0.0%"
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${oneDecimal.format(Math.abs(value))}%`;
}

/** Timestamps are shown in the business timezone for every viewer. */
export const formatTimestamp = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone }).format(
    new Date(iso),
  );
