/** Who may do what. Pure data, shared by the API guard and the interface. */
import type { Domain } from "@/types/operations";

export const MANAGEMENT_ROLES = ["SUPER_ADMIN", "MANAGEMENT"] as const;
export const FACTORY_ROLES = [
  "FACTORY_MANAGER",
  "PRODUCTION_SUPERVISOR",
  "QUALITY_MANAGER",
  "INVENTORY_MANAGER",
] as const;
export const ROLES = [...MANAGEMENT_ROLES, ...FACTORY_ROLES] as const;
export type Role = (typeof ROLES)[number];
export type Portal = "management" | "factory";

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super admin",
  MANAGEMENT: "Management",
  FACTORY_MANAGER: "Factory manager",
  PRODUCTION_SUPERVISOR: "Production supervisor",
  QUALITY_MANAGER: "Quality manager",
  INVENTORY_MANAGER: "Inventory manager",
};

const PERMISSIONS = {
  "company:view": MANAGEMENT_ROLES,
  "targets:manage": MANAGEMENT_ROLES,
  "users:manage": MANAGEMENT_ROLES,
  "settings:manage": MANAGEMENT_ROLES,
  "alerts:manage": MANAGEMENT_ROLES,
  "alerts:acknowledge": [...MANAGEMENT_ROLES, "FACTORY_MANAGER"],
  // Operational data is entered by the factories only; management monitors it.
  "submit:production": ["FACTORY_MANAGER", "PRODUCTION_SUPERVISOR"],
  "submit:equipment": ["FACTORY_MANAGER", "PRODUCTION_SUPERVISOR"],
  "submit:quality": ["FACTORY_MANAGER", "QUALITY_MANAGER"],
  "submit:deliveries": ["FACTORY_MANAGER", "INVENTORY_MANAGER"],
  "submit:inventory": ["FACTORY_MANAGER", "INVENTORY_MANAGER"],
  "records:void": ["FACTORY_MANAGER"],
} satisfies Record<`submit:${Domain}`, readonly Role[]> & Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role, permission: Permission): boolean =>
  (PERMISSIONS[permission] as readonly Role[]).includes(role);

export const portalOf = (role: Role): Portal =>
  (MANAGEMENT_ROLES as readonly Role[]).includes(role) ? "management" : "factory";

export const homeOf = (role: Role): string =>
  portalOf(role) === "management" ? "/management/overview" : "/factory/dashboard";

/** Management may administer factory users; only a super admin may administer management. */
export const canAdminister = (actor: Role, target: Role): boolean =>
  actor === "SUPER_ADMIN" || (actor === "MANAGEMENT" && portalOf(target) === "factory");
