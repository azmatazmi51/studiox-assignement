import type { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ConflictError, ForbiddenError, InvalidInputError, NotFoundError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";
import { ROLE_LABELS, canAdminister, portalOf } from "@/lib/permissions";
import type { createUserSchema, updateUserSchema } from "@/lib/validations/admin";
import type { SessionUser } from "@/types/auth";
import type { UserItem } from "@/types/user";
import { recordAudit, type Snapshot } from "./audit.service";

const select = {
  id: true,
  name: true,
  email: true,
  title: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  factories: {
    select: { factory: { select: { id: true, code: true, name: true } } },
    orderBy: { factory: { code: "asc" } },
  },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof select }>;

const toItem = (actor: SessionUser, { factories, lastLoginAt, ...user }: UserRow): UserItem => ({
  ...user,
  lastLoginAt: lastLoginAt?.toISOString() ?? null,
  factories: factories.map(({ factory }) => factory),
  canEdit: user.id !== actor.id && canAdminister(actor.role, user.role),
});

const snapshot = (user: UserRow): Snapshot => ({
  record: user.email,
  name: user.name,
  title: user.title,
  role: user.role,
  isActive: user.isActive,
  factories: user.factories.map(({ factory }) => factory.code),
});

function assertMayAssign(actor: SessionUser, role: UserRow["role"]) {
  if (!canAdminister(actor.role, role)) {
    throw new ForbiddenError(`Only a super admin can manage the ${ROLE_LABELS[role]} role.`);
  }
}

/** Management roles see every factory, so an assignment would only mislead. */
async function assignments(role: UserRow["role"], factoryIds: string[]) {
  if (portalOf(role) === "management") return [];
  const unique = [...new Set(factoryIds)];
  const count = await prisma.factory.count({ where: { id: { in: unique } } });
  if (count !== unique.length)
    throw new InvalidInputError("factoryIds", "One of these factories does not exist.");
  return unique.map((factoryId) => ({ factoryId }));
}

export async function listUsers(actor: SessionUser): Promise<UserItem[]> {
  const rows = await prisma.user.findMany({ select, orderBy: [{ role: "asc" }, { email: "asc" }] });
  return rows.map((row) => toItem(actor, row));
}

export async function createUser(
  actor: SessionUser,
  input: z.output<typeof createUserSchema>,
): Promise<UserItem> {
  assertMayAssign(actor, input.role);
  const { password, factoryIds, ...data } = input;
  const [passwordHash, factories] = await Promise.all([
    hashPassword(password),
    assignments(input.role, factoryIds),
  ]);
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { ...data, passwordHash, factories: { create: factories } },
        select,
      });
      await recordAudit(tx, {
        userId: actor.id,
        factoryId: null,
        entityType: "USER",
        entityId: user.id,
        action: "CREATE",
        newValues: snapshot(user),
      });
      return toItem(actor, user);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictError("Another user already has this email address.");
    }
    throw error;
  }
}

export async function updateUser(
  actor: SessionUser,
  id: string,
  input: z.output<typeof updateUserSchema>,
): Promise<UserItem> {
  if (id === actor.id) throw new ForbiddenError("You cannot change your own role or access.");
  const { password, factoryIds, ...data } = input;
  const [passwordHash, factories] = await Promise.all([
    password ? hashPassword(password) : undefined,
    assignments(input.role, factoryIds),
  ]);
  return prisma.$transaction(async (tx) => {
    const before = await tx.user.findUnique({ where: { id }, select });
    if (!before) throw new NotFoundError("User", id);
    assertMayAssign(actor, before.role);
    assertMayAssign(actor, input.role);
    const after = await tx.user.update({
      where: { id },
      data: { ...data, passwordHash, factories: { deleteMany: {}, create: factories } },
      select,
    });
    if (passwordHash || !after.isActive) await tx.session.deleteMany({ where: { userId: id } });
    await recordAudit(tx, {
      userId: actor.id,
      factoryId: null,
      entityType: "USER",
      entityId: id,
      action: "UPDATE",
      previousValues: snapshot(before),
      newValues: { ...snapshot(after), ...(passwordHash && { password: "changed" }) },
    });
    return toItem(actor, after);
  });
}

/** Signs out every other device of the user. */
export async function changePassword(user: SessionUser, current: string, next: string): Promise<void> {
  const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(current, passwordHash))) {
    throw new InvalidInputError("currentPassword", "The current password is incorrect.");
  }
  const hash = await hashPassword(next);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash: hash } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await recordAudit(tx, {
      userId: user.id,
      factoryId: null,
      entityType: "USER",
      entityId: user.id,
      action: "UPDATE",
      newValues: { record: user.email, password: "changed" },
    });
  });
}
