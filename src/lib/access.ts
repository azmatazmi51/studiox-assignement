import { ForbiddenError } from "@/lib/errors";
import { portalOf } from "@/lib/permissions";
import type { FactoryRef, SessionUser } from "@/types/auth";

export const isManagement = (user: SessionUser) => portalOf(user.role) === "management";

export const canAccessFactory = (user: SessionUser, factoryId: string) =>
  isManagement(user) || user.factories.some(({ id }) => id === factoryId);

/**
 * The factory a factory user is working on. `requested` comes from the browser and only ever
 * picks from the factories assigned to the user in the database.
 */
export function assignedFactory(user: SessionUser, requested?: string): FactoryRef {
  const factory = requested
    ? user.factories.find(({ id, code }) => id === requested || code === requested)
    : user.factories[0];
  if (!factory) {
    throw new ForbiddenError(
      requested ? "You do not have access to this factory." : "No factory is assigned to your account.",
    );
  }
  return factory;
}

/** Narrows a report filter to what the user may see. Management filters pass through. */
export const scoped = <Q extends { factoryId?: string }>(user: SessionUser, query: Q): Q =>
  isManagement(user) ? query : { ...query, factoryId: assignedFactory(user, query.factoryId).id };
