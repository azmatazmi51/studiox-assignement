import { prisma } from "@/lib/prisma";
import { dbToDay } from "@/lib/date-filters";
import { NotFoundError } from "@/lib/errors";
import type { FactoryDetail, FactorySummary, FilterOption } from "@/types/factory";
import type { PeriodQuery } from "@/types/reporting";
import {
  OVERVIEW_CARDS,
  buildCards,
  getFactoryPerformance,
  getProductPerformance,
  getTrend,
  listFactories,
} from "./performance.service";
import { resolvePeriodContext } from "./period.service";
import { getThresholds } from "./settings.service";

export { listFactories };

/** @param idOrCode database id or public code such as FAC-02 */
export async function getFactory(idOrCode: string): Promise<FactorySummary> {
  const row = await prisma.factory.findFirst({
    where: { OR: [{ id: idOrCode }, { code: idOrCode }] },
    omit: { createdAt: true, updatedAt: true },
  });
  if (!row) throw new NotFoundError("Factory", idOrCode);
  return { ...row, commissionedOn: dbToDay(row.commissionedOn) };
}

export async function getFactoryDetail(idOrCode: string, query: PeriodQuery): Promise<FactoryDetail> {
  const [{ id: factoryId }, context, thresholds] = await Promise.all([
    getFactory(idOrCode),
    resolvePeriodContext(query),
    getThresholds(),
  ]);
  const [performance, trend, products] = await Promise.all([
    getFactoryPerformance(context, thresholds, { factoryId }),
    getTrend(context.period, { factoryId }),
    getProductPerformance(context.period, thresholds, { factoryId }),
  ]);
  return {
    period: context.period,
    thresholds,
    factory: performance.factories[0],
    cards: buildCards(OVERVIEW_CARDS, performance, trend, thresholds),
    trend,
    products,
  };
}

export async function getFilterOptions(): Promise<{
  factories: FilterOption[];
  products: FilterOption[];
}> {
  const [factories, products] = await Promise.all([
    prisma.factory.findMany({ select: { code: true, name: true }, orderBy: { code: "asc" } }),
    prisma.product.findMany({ select: { sku: true, name: true }, orderBy: { sku: "asc" } }),
  ]);
  return {
    factories: factories.map(({ code, name }) => ({ value: code, label: name })),
    products: products.map(({ sku, name }) => ({ value: sku, label: name })),
  };
}
