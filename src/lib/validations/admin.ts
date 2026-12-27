import { z } from "zod";
import { ROLES, portalOf } from "@/lib/permissions";
import { AUDIT_ENTITIES } from "@/types/audit";
import { day, identifier, optional, pagingShape } from "./query";

const email = z
  .string({ error: "Enter an email address." })
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("Enter a valid email address."));
const newPassword = z
  .string({ error: "Enter a password." })
  .min(10, "Use at least 10 characters.")
  .max(128, "Use at most 128 characters.");

export const signInSchema = z.object({
  email,
  password: z.string({ error: "Enter your password." }).min(1, "Enter your password.").max(128),
});
export const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(128),
  newPassword,
});

export const MAX_TARGET = 10_000_000;
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use the format yyyy-MM.");

export const targetsQuerySchema = z.object({ month, factoryId: optional(identifier) });
export const targetSchema = z.object({
  factoryId: identifier,
  productId: identifier,
  period: z.enum(["DAILY", "MONTHLY"]),
  /** Any day of the month for a monthly target. */
  date: day,
  quantity: z
    .number({ error: "Enter a number." })
    .int("Use a whole number.")
    .min(0, "Must be 0 or more.")
    .max(MAX_TARGET, "This number is too large."),
});
export const removeTargetSchema = z.object({ factoryId: identifier, productId: identifier, date: day });
export const copyTargetsSchema = z.object({ month });

const userShape = {
  name: z.string({ error: "Enter a name." }).trim().min(2, "Enter a name.").max(100),
  title: z.string({ error: "Enter a job title." }).trim().min(2, "Enter a job title.").max(100),
  role: z.enum(ROLES, { error: "Choose a role." }),
  factoryIds: z.array(identifier).max(50).default([]),
};
const checkFactories = (
  { role, factoryIds }: { role: (typeof ROLES)[number]; factoryIds: string[] },
  ctx: z.RefinementCtx,
) => {
  if (portalOf(role) === "factory" && factoryIds.length === 0) {
    ctx.addIssue({ code: "custom", path: ["factoryIds"], message: "Assign at least one factory." });
  }
};
export const createUserSchema = z
  .object({ ...userShape, email, password: newPassword })
  .superRefine(checkFactories);
export const updateUserSchema = z
  .object({ ...userShape, isActive: z.boolean(), password: optional(newPassword) })
  .superRefine(checkFactories);

export const auditSchema = z.object({
  ...pagingShape,
  factoryId: optional(identifier),
  entityType: optional(z.enum(AUDIT_ENTITIES)),
  entityId: optional(identifier),
});
