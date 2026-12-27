import { DOMAINS } from "./operations";

/** `overview` covers the executive overview and, with a factory filter, one factory. */
export const EXPORT_REPORTS = ["overview", ...DOMAINS] as const;
export type ExportReport = (typeof EXPORT_REPORTS)[number];
