import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { RateLimitedError, UnauthenticatedError } from "@/lib/errors";
import { SESSION_COOKIE } from "@/lib/session-name";
import { verifyPassword } from "@/lib/password";
import type { SessionUser } from "@/types/auth";

export { SESSION_COOKIE };
export const SESSION_HOURS = 12;

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const userSelect = {
  id: true,
  name: true,
  email: true,
  title: true,
  role: true,
  factories: {
    select: { factory: { select: { id: true, code: true, name: true } } },
    orderBy: { factory: { code: "asc" } },
  },
} as const;

/** Reads role and factories fresh, so a change made by an administrator applies at once. */
export async function findSessionUser(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() }, user: { isActive: true } },
    select: { user: { select: userSelect } },
  });
  if (!session) return null;
  const { factories, ...user } = session.user;
  return { ...user, factories: factories.map(({ factory }) => factory) };
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3_600_000);
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } }),
  ]);
  return { token, expiresAt };
}

export async function deleteSession(token: string): Promise<void> {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/** Failed sign-ins per email, known or not, so the limit does not reveal which accounts exist. */
const failures = new Map<string, { count: number; until: number }>();

function assertNotLocked(email: string) {
  const entry = failures.get(email);
  if (entry && entry.until < Date.now()) failures.delete(email);
  else if (entry && entry.count >= MAX_FAILURES) {
    throw new RateLimitedError(`Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.`);
  }
}

function recordFailure(email: string) {
  if (failures.size > 10_000) failures.clear();
  failures.set(email, {
    count: (failures.get(email)?.count ?? 0) + 1,
    until: Date.now() + LOCK_MINUTES * 60_000,
  });
}

export async function signIn(email: string, password: string) {
  assertNotLocked(email);
  // Counted before the slow hash, so parallel guesses cannot slip past the limit.
  recordFailure(email);
  const user = await prisma.user.findUnique({ where: { email } });
  const isValid = await verifyPassword(password, user?.passwordHash ?? null);
  if (!user || !isValid || !user.isActive) {
    throw new UnauthenticatedError("The email or password is incorrect.");
  }
  failures.delete(email);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return { role: user.role, ...(await createSession(user.id)) };
}
