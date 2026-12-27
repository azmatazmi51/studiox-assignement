export const AUDIT_ENTITIES = [
  "PRODUCTION",
  "EQUIPMENT",
  "DELIVERY",
  "QUALITY",
  "INVENTORY",
  "TARGET",
  "ALERT",
  "THRESHOLD",
  "USER",
] as const;
export type AuditEntity = (typeof AUDIT_ENTITIES)[number];
export type AuditAction = "CREATE" | "UPDATE" | "CORRECT" | "VOID" | "ACKNOWLEDGE" | "RESOLVE";

type Values = Record<string, string | number | boolean | string[] | null>;

export interface AuditItem {
  id: string;
  at: string;
  user: string;
  factory: string | null;
  entityType: AuditEntity;
  entityId: string;
  action: AuditAction;
  reason: string | null;
  previousValues: Values | null;
  newValues: Values | null;
}
