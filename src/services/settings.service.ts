import { prisma } from "@/lib/prisma";
import { DEFAULT_THRESHOLDS } from "@/lib/metrics";
import { METRIC_TYPES, type Thresholds } from "@/types/metrics";
import { recordAudit, type Snapshot } from "./audit.service";

export async function getThresholds(): Promise<Thresholds> {
  const rows = await prisma.metricThreshold.findMany();
  const thresholds = { ...DEFAULT_THRESHOLDS };
  for (const row of rows) {
    thresholds[row.metricType] = {
      target: row.targetValue.toNumber(),
      warning: row.warningThreshold.toNumber(),
      critical: row.criticalThreshold.toNumber(),
    };
  }
  return thresholds;
}

const flatten = (thresholds: Thresholds): Snapshot =>
  Object.fromEntries(
    METRIC_TYPES.map((metric) => {
      const { target, warning, critical } = thresholds[metric];
      return [metric, `target ${target}, warning ${warning}, critical ${critical}`];
    }),
  );

/** @param userId null only while seeding. */
export async function updateThresholds(thresholds: Thresholds, userId: string | null): Promise<Thresholds> {
  const before = await getThresholds();
  await prisma.$transaction(async (tx) => {
    for (const metricType of METRIC_TYPES) {
      const { target, warning, critical } = thresholds[metricType];
      const values = { targetValue: target, warningThreshold: warning, criticalThreshold: critical };
      await tx.metricThreshold.upsert({
        where: { metricType },
        create: { metricType, ...values },
        update: values,
      });
    }
    if (!userId) return;
    await recordAudit(tx, {
      userId,
      factoryId: null,
      entityType: "THRESHOLD",
      entityId: "thresholds",
      action: "UPDATE",
      previousValues: flatten(before),
      newValues: flatten(thresholds),
    });
  });
  return getThresholds();
}
