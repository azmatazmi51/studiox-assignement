import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { AuditAction, AuditEntity, AuditItem } from "@/types/audit";
import type { Paginated } from "@/types/operations";

/** Plain values only; dates are written as yyyy-MM-dd. */
export type Snapshot = Record<string, string | number | boolean | string[] | null>;

/** Must run in the same transaction as the change it describes. */
export async function recordAudit(
  tx: Prisma.TransactionClient,
  entry: {
    userId: string;
    factoryId: string | null;
    entityType: AuditEntity;
    entityId: string;
    action: AuditAction;
    previousValues?: Snapshot;
    newValues?: Snapshot;
    reason?: string;
  },
): Promise<void> {
  await tx.auditLog.create({ data: entry });
}

export async function listAudit(
  filter: { factoryIds?: string[]; factoryId?: string; entityType?: AuditEntity; entityId?: string },
  { page, pageSize }: { page: number; pageSize: number },
): Promise<Paginated<AuditItem>> {
  const where: Prisma.AuditLogWhereInput = {
    entityType: filter.entityType,
    entityId: filter.entityId,
    AND: [
      filter.factoryIds ? { factoryId: { in: filter.factoryIds } } : {},
      filter.factoryId ? { factory: { OR: [{ id: filter.factoryId }, { code: filter.factoryId }] } } : {},
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { name: true } }, factory: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count({ where }),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      at: row.createdAt.toISOString(),
      user: row.user?.name ?? "System",
      factory: row.factory?.name ?? null,
      entityType: row.entityType,
      entityId: row.entityId,
      action: row.action,
      reason: row.reason,
      previousValues: row.previousValues as Snapshot | null,
      newValues: row.newValues as Snapshot | null,
    })),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
