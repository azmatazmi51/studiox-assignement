/**
 * Generates reproducible demo data. Replaces everything in the database.
 *
 * The physics hang together: units come from targets × plant performance, machine minutes
 * from units × cycle time, inspections from units built, and stock from good units received
 * minus units shipped. KPIs computed by the app therefore agree with each other.
 */
import "dotenv/config";
import { faker } from "@faker-js/faker";
import { fakerEN_IN } from "@faker-js/faker";
import { prisma } from "../src/lib/prisma";
import {
  DEFAULT_TIMEZONE,
  addToDay,
  buildBuckets,
  countDays,
  dayToDb,
  isValidDay,
  todayInTimezone,
} from "../src/lib/date-filters";
import { DEFAULT_THRESHOLDS } from "../src/lib/metrics";
import { hashPassword } from "../src/lib/password";
import { SHIFTS, sharePart, shiftTarget } from "../src/lib/planning";
import { evaluateAlerts, evaluateMissingSubmissions } from "../src/services/alert.service";
import { updateThresholds } from "../src/services/settings.service";
import type { Role } from "../src/lib/permissions";
import type { Prisma } from "../src/generated/prisma/client";
import { FACTORIES, PRODUCTS, type FactoryProfile } from "./seed-data";

const SEED = Number(process.env.SEED_VALUE ?? 20260101);
const HISTORY_MONTHS = 24;
/** Recent production is reported per shift; older records cover the full day. */
const SHIFT_DAYS = 14;
/** Its last day lacks equipment and quality records, to show how missing data is reported. */
const INCOMPLETE_FACTORY = "FAC-11";
const MINUTES_PER_MACHINE_DAY = 1320; // 22 h after planned maintenance
/** Peaks before the festive season, dips in early spring. Index 0 = January. */
const SEASON = [0.98, 0.96, 0.98, 1.0, 1.01, 1.0, 1.01, 1.03, 1.06, 1.07, 1.02, 0.99];

// ── Random helpers (all driven by the faker seed) ───────────────────────────

const uniform = (min: number, max: number) => faker.number.float({ min, max });
const chance = (probability: number) => uniform(0, 1) < probability;
function normal(mean: number, deviation: number) {
  const u = Math.max(uniform(0, 1), 1e-9);
  return mean + deviation * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * uniform(0, 1));
}
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

async function insert<T>(rows: T[], write: (chunk: T[]) => Promise<unknown>) {
  const size = 2500; // stays under PostgreSQL's bind-parameter limit
  for (let i = 0; i < rows.length; i += size) await write(rows.slice(i, i + size));
}

/** Runs independent jobs a few at a time; the pool and the database stay responsive. */
async function inParallel<T>(jobs: T[], run: (job: T) => Promise<unknown>, workers = 6) {
  const queue = [...jobs];
  const work = async () => {
    for (let job = queue.shift(); job !== undefined; job = queue.shift()) await run(job);
  };
  await Promise.all(Array.from({ length: workers }, work));
}

// ── Calendar ────────────────────────────────────────────────────────────────

function seedCalendar() {
  const today = todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);
  const pinned = process.env.SEED_END_DATE;
  if (pinned && !isValidDay(pinned)) throw new Error(`Invalid SEED_END_DATE: ${pinned}`);
  const end = pinned ?? addToDay(today, -1); // yesterday is the last completed day
  const [year, month] = end.split("-").map(Number);
  const start = `${year - HISTORY_MONTHS / 12}-${String(month).padStart(2, "0")}-01`;
  // Targets run to the end of next January so current week, month and year are all planned.
  return { start, end, targetEnd: `${year + 1}-01-31` };
}

// ── Per-factory generation ──────────────────────────────────────────────────

interface Generated {
  production: Prisma.ProductionRecordCreateManyInput[];
  targets: Prisma.ProductionTargetCreateManyInput[];
  equipment: Prisma.EquipmentRecordCreateManyInput[];
  deliveries: Prisma.DeliveryRecordCreateManyInput[];
  quality: Prisma.QualityRecordCreateManyInput[];
  inventory: Prisma.InventoryRecordCreateManyInput[];
}

const REASONS = ["SOLDERING", "COMPONENT_FAILURE", "FUNCTIONAL_TEST", "COSMETIC", "DIMENSIONAL"] as const;

const factoryId = (index: number) => `factory-${String(index + 1).padStart(2, "0")}`;
const userId = (role: string, index: number) => `${role}-${String(index + 1).padStart(2, "0")}`;
const productId = (index: number) => `product-${String(index + 1).padStart(2, "0")}`;

/** Share of the plant's output per product; sums to 1. */
function productMix(profile: FactoryProfile) {
  const weights = profile.products.map(() => uniform(0.7, 1.4));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => weight / total);
}

function machineCount(profile: FactoryProfile, mix: number[]) {
  const cycle = mix.reduce((sum, share, i) => sum + share * PRODUCTS[profile.products[i]].cycle, 0);
  const dailyMinutes = (profile.monthlyTarget / 30.4) * cycle * 1.04;
  // Sized so that meeting the target needs about 81% of machine time (87% availability × 93% speed).
  return Math.ceil(dailyMinutes / (0.81 * MINUTES_PER_MACHINE_DAY));
}

/** Monthly targets per product, and the daily plan that adds up to them exactly. */
function planProduction(profile: FactoryProfile, mix: number[], calendar: ReturnType<typeof seedCalendar>) {
  const plan = new Map<string, number[]>();
  const monthly: { start: string; end: string; quantities: number[] }[] = [];
  const months = buildBuckets({ start: calendar.start, end: calendar.targetEnd }, "monthly");

  months.forEach((month, index) => {
    const factor = profile.seasonal
      ? (1 + (0.04 * index) / 12) * SEASON[Number(month.start.slice(5, 7)) - 1]
      : 1;
    const total = Math.round((profile.monthlyTarget * factor) / 100) * 100;
    const quantities = mix.map((share) => Math.floor(total * share));
    quantities[0] += total - quantities.reduce((sum, quantity) => sum + quantity, 0);
    monthly.push({ start: month.start, end: month.end, quantities });

    const days = countDays(month);
    for (let day = 0; day < days; day++) {
      plan.set(
        addToDay(month.start, day),
        quantities.map(
          (quantity) => Math.round((quantity * (day + 1)) / days) - Math.round((quantity * day) / days),
        ),
      );
    }
  });
  return { plan, monthly };
}

function generateFactory(
  profile: FactoryProfile,
  index: number,
  mix: number[],
  machines: number,
  calendar: ReturnType<typeof seedCalendar>,
): Generated {
  const out: Generated = {
    production: [],
    targets: [],
    equipment: [],
    deliveries: [],
    quality: [],
    inventory: [],
  };
  const id = factoryId(index);
  const { plan, monthly } = planProduction(profile, mix, calendar);

  for (const month of monthly) {
    month.quantities.forEach((targetQuantity, i) =>
      out.targets.push({
        factoryId: id,
        productId: productId(profile.products[i]),
        targetPeriod: "MONTHLY",
        startDate: dayToDb(month.start),
        endDate: dayToDb(month.end),
        targetQuantity,
      }),
    );
  }
  // Republic Day: a daily target of 0 marks a day without production.
  const holiday = dayToDb(`${calendar.targetEnd.slice(0, 4)}-01-26`);
  for (const product of profile.products) {
    out.targets.push({
      factoryId: id,
      productId: productId(product),
      targetPeriod: "DAILY",
      startDate: holiday,
      endDate: holiday,
      targetQuantity: 0,
    });
  }

  // Daily operations
  const struggling = profile.utilization < 0.8;
  const totalDays = countDays(calendar);
  const stock = profile.products.map((_, i) =>
    Math.round(((profile.monthlyTarget * mix[i]) / 30.4) * profile.achievement[0] * profile.stockCover),
  );
  let monthFactor = 1;
  let noise = 0;
  let outageDays = 0;

  for (let offset = 0; offset < totalDays; offset++) {
    const day = addToDay(calendar.start, offset);
    const date = dayToDb(day);
    if (day.endsWith("-01")) {
      monthFactor = normal(1, struggling ? 0.035 : 0.012);
      // Even good plants have an off month now and then.
      if (!struggling && chance(0.05)) monthFactor *= uniform(0.88, 0.93);
    }
    noise = 0.6 * noise + normal(0, 0.02);
    if (outageDays > 0) outageDays -= 1;
    else if (chance(struggling ? 0.014 : 0.003)) outageDays = faker.number.int({ min: 1, max: 2 });

    const progress = offset / Math.max(1, totalDays - 1);
    const trend = profile.achievement[0] + (profile.achievement[1] - profile.achievement[0]) * progress;
    const outage = outageDays > 0 ? uniform(0.55, 0.75) : 1;
    const performance = clamp(trend * monthFactor * (1 + noise) * outage, 0.3, 1.12);

    const isIncomplete = profile.code === INCOMPLETE_FACTORY && offset === totalDays - 1;

    const planned = plan.get(day)!;
    let units = 0;
    let goodUnits = 0;
    let idealMinutes = 0;

    profile.products.forEach((product, i) => {
      const plannedQuantity = planned[i];
      const actualQuantity = Math.round(plannedQuantity * performance * normal(1, 0.03));
      const failureRate = clamp(normal(1 - profile.firstPassYield, 0.007), 0.003, 0.2);
      const failures = Math.round(actualQuantity * failureRate);
      const defectiveQuantity = Math.round(failures * uniform(0.25, 0.45));
      const reworkedQuantity = failures - defectiveQuantity;
      const good = actualQuantity - defectiveQuantity;
      const keys = { factoryId: id, productId: productId(product) };

      const production = { ...keys, productionDate: date, submittedById: userId("production", index) };
      if (offset < totalDays - SHIFT_DAYS) {
        out.production.push({ ...production, plannedQuantity, actualQuantity, defectiveQuantity });
      } else {
        SHIFTS.forEach((shift, part) =>
          out.production.push({
            ...production,
            shift,
            plannedQuantity: shiftTarget(plannedQuantity, shift),
            actualQuantity: sharePart(actualQuantity, part, SHIFTS.length),
            defectiveQuantity: Math.min(
              sharePart(defectiveQuantity, part, SHIFTS.length),
              sharePart(actualQuantity, part, SHIFTS.length),
            ),
          }),
        );
      }
      if (!isIncomplete)
        out.quality.push({
          ...keys,
          submittedById: userId("quality", index),
          rejectionReasons: defectiveQuantity > 0 ? [REASONS[(offset + i) % REASONS.length]] : [],
          inspectionDate: date,
          totalInspected: actualQuantity,
          passedFirstTime: actualQuantity - failures,
          defectiveUnits: defectiveQuantity,
          reworkedUnits: reworkedQuantity,
        });

      // Shipments pull stock back towards the plant's usual cover.
      const openingQuantity = stock[i];
      const demand = plannedQuantity * trend;
      const correction = (openingQuantity - demand * profile.stockCover) * 0.06;
      const issuedQuantity = Math.round(
        clamp(demand * normal(1, 0.12) + correction, 0, openingQuantity + good),
      );
      // Derived, so that it does not shift the random sequence of everything after it.
      const damagedQuantity = Math.min(
        (offset + i) % 9 === 0 ? Math.ceil(good * 0.002) : 0,
        openingQuantity + good - issuedQuantity,
      );
      const closingQuantity = openingQuantity + good - issuedQuantity - damagedQuantity;
      stock[i] = closingQuantity;
      out.inventory.push({
        ...keys,
        snapshotDate: date,
        openingQuantity,
        receivedQuantity: good,
        issuedQuantity,
        damagedQuantity,
        closingQuantity,
        submittedById: userId("inventory", index),
        inventoryValue: closingQuantity * PRODUCTS[product].unitCost,
      });

      units += actualQuantity;
      goodUnits += good;
      idealMinutes += actualQuantity * PRODUCTS[product].cycle;
    });

    const availableMinutes = machines * MINUTES_PER_MACHINE_DAY;
    const utilization = profile.utilization * (0.6 + 0.4 * (performance / trend)) * normal(1, 0.015);
    // Machines cannot run faster than their ideal cycle time.
    const operatingMinutes = Math.round(
      clamp(utilization * availableMinutes, idealMinutes / 0.985, availableMinutes * 0.98),
    );
    const isDown = outageDays > 0;
    const downtimeMinutes = availableMinutes - operatingMinutes;
    if (!isIncomplete)
      out.equipment.push({
        factoryId: id,
        submittedById: userId("production", index),
        equipmentStatus: isDown
          ? "BREAKDOWN"
          : operatingMinutes < availableMinutes * 0.7
            ? "PARTIAL"
            : "RUNNING",
        downtimeReason:
          downtimeMinutes === 0
            ? null
            : isDown
              ? "BREAKDOWN"
              : offset % 5 === 0
                ? "PLANNED_MAINTENANCE"
                : "CHANGEOVER",
        recordDate: date,
        availableMinutes,
        operatingMinutes,
        idealProductionTime: Math.min(idealMinutes, operatingMinutes),
        totalUnits: units,
        goodUnits,
        downtimeMinutes,
      });
  }

  // Orders start three weeks early so that deliveries are in full swing on day one.
  const ordersPerDay = 5 + profile.monthlyTarget / 6000;
  for (let offset = -21; offset < totalDays; offset++) {
    const orderDay = addToDay(calendar.start, offset);
    const orders = Math.max(1, Math.round(normal(ordersPerDay, 1.6)));
    for (let n = 1; n <= orders; n++) {
      const lead = faker.number.int({ min: 4, max: 12 });
      const expected = addToDay(orderDay, lead);
      const isLate = chance(profile.lateRate);
      const actual = addToDay(
        expected,
        isLate ? faker.number.int({ min: 1, max: 8 }) : -faker.number.int({ min: 0, max: 2 }),
      );
      const isDelivered = actual <= calendar.end;
      out.deliveries.push({
        factoryId: id,
        orderId: `SO-${profile.code.slice(4)}-${orderDay.replaceAll("-", "").slice(2)}-${String(n).padStart(2, "0")}`,
        customerName: fakerEN_IN.company.name(),
        orderDate: dayToDb(orderDay),
        expectedDeliveryDate: dayToDb(expected),
        actualDeliveryDate: isDelivered ? dayToDb(actual) : null,
        orderedQuantity: Math.max(
          1,
          Math.round(profile.monthlyTarget / 30.4 / orders / 10) * 10 + ((n * 7) % 5) * 10,
        ),
        dispatchStatus: isDelivered
          ? "DELIVERED"
          : expected <= addToDay(calendar.end, 2)
            ? "DISPATCHED"
            : "PENDING",
        submittedById: userId("inventory", index),
        deliveryStatus: !isDelivered ? "PENDING" : isLate ? "LATE" : "ON_TIME",
      });
    }
  }
  return out;
}

// ── Alert history ───────────────────────────────────────────────────────────

/**
 * Runs the real alert engine over every past week and month, then ages the results:
 * old alerts are resolved, recent ones acknowledged, the current ones left untouched.
 */
async function seedAlerts(calendar: ReturnType<typeof seedCalendar>, userIds: string[]) {
  const range = { start: calendar.start, end: calendar.end };
  const weeks = buildBuckets(range, "weekly").filter(
    (week) => week.start !== calendar.start || countDays(week) === 7,
  );
  await inParallel(
    [
      ...weeks.map(({ start }) => ({ period: "weekly" as const, startDate: start })),
      ...buildBuckets(range, "monthly").map(({ start }) => ({
        period: "monthly" as const,
        startDate: start,
      })),
    ],
    evaluateAlerts,
  );

  const alerts = await prisma.alert.findMany({
    orderBy: [{ reportingPeriodStart: "asc" }, { factoryId: "asc" }, { metricType: "asc" }],
  });
  const at = (day: Date, plusDays: number) =>
    new Date(
      Math.min(
        day.getTime() + plusDays * 86_400_000 + faker.number.int({ min: 3, max: 11 }) * 3_600_000,
        Date.now() - 60_000,
      ),
    );
  const dataEnd = dayToDb(calendar.end).getTime();

  const updates = alerts.map((alert) => {
    const ageDays = (dataEnd - alert.reportingPeriodEnd.getTime()) / 86_400_000;
    const createdAt = at(alert.evaluatedThrough, 1);
    const reviewer = faker.helpers.arrayElement(userIds);
    const acknowledged = { acknowledgedAt: at(alert.evaluatedThrough, 2), acknowledgedById: reviewer };
    const data: Prisma.AlertUncheckedUpdateInput = { createdAt };
    if (ageDays > 45 || (ageDays > 10 && chance(0.6))) {
      Object.assign(data, acknowledged, {
        status: "RESOLVED",
        isRead: true,
        resolvedAt: at(alert.evaluatedThrough, faker.number.int({ min: 3, max: 9 })),
        resolvedById: reviewer,
      });
    } else if (ageDays > 0) {
      if (chance(0.6)) Object.assign(data, acknowledged, { status: "ACKNOWLEDGED", isRead: true });
    }
    return { where: { id: alert.id }, data };
  });
  await inParallel(updates, (update) => prisma.alert.update(update));
  return alerts.length;
}

// ── Users ───────────────────────────────────────────────────────────────────

/** One account per role and factory. Returns the managers who review alerts. */
async function seedUsers(): Promise<string[]> {
  const passwordHash = await hashPassword(process.env.SEED_PASSWORD ?? "Nexora@2026");
  const factories = await prisma.factory.findMany({ orderBy: { code: "asc" } });
  const user = (id: string, email: string, name: string, title: string, role: Role) => ({
    id,
    email: `${email}@nexora.example`,
    name,
    title,
    role,
    passwordHash,
  });
  const person = () => fakerEN_IN.person.fullName().replace(/^(Dr|Mr|Mrs|Ms|Miss|Prof|Shri|Smt)\.? /, "");
  await prisma.user.createMany({
    data: [
      user("super-admin", "admin", "Kavya Raman", "Platform administrator", "SUPER_ADMIN"),
      user("operations-head", "ops.head", "Aarav Mehta", "Head of Operations", "MANAGEMENT"),
      user("regional-north", "regional.north", "Priya Nair", "Regional manager, North", "FACTORY_MANAGER"),
      ...factories.flatMap((factory, index) => {
        const plant = factory.code.toLowerCase().replace("-", "");
        return [
          user(
            userId("manager", index),
            `manager.${plant}`,
            factory.managerName,
            "Plant manager",
            "FACTORY_MANAGER",
          ),
          user(
            userId("production", index),
            `production.${plant}`,
            person(),
            "Shift supervisor",
            "PRODUCTION_SUPERVISOR",
          ),
          user(userId("quality", index), `quality.${plant}`, person(), "Quality lead", "QUALITY_MANAGER"),
          user(
            userId("inventory", index),
            `inventory.${plant}`,
            person(),
            "Stores and dispatch lead",
            "INVENTORY_MANAGER",
          ),
        ];
      }),
    ],
  });
  await prisma.userFactory.createMany({
    data: [
      ...factories.flatMap((factory, index) =>
        ["manager", "production", "quality", "inventory"].map((role) => ({
          userId: userId(role, index),
          factoryId: factory.id,
        })),
      ),
      ...factories.slice(0, 2).map((factory) => ({ userId: "regional-north", factoryId: factory.id })),
    ],
  });
  return ["operations-head", "super-admin"];
}

// ── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const startedAt = Date.now();
  faker.seed(SEED);
  fakerEN_IN.seed(SEED);
  const calendar = seedCalendar();
  console.log(`Seeding ${calendar.start} to ${calendar.end} (seed ${SEED})…`);

  await prisma.$executeRaw`
    TRUNCATE "Alert", "MetricThreshold", "audit_logs", "Session", "UserFactory", "User", "InventoryRecord", "QualityRecord",
             "DeliveryRecord", "EquipmentRecord", "ProductionTarget", "ProductionRecord",
             "Product", "Factory"`;

  await updateThresholds(DEFAULT_THRESHOLDS, null);
  await prisma.product.createMany({
    data: PRODUCTS.map(({ sku, name, category, unitCost, cycle }, index) => ({
      id: productId(index),
      sku,
      name,
      category,
      unitCost,
      idealCycleMinutes: cycle,
    })),
  });

  const plants = FACTORIES.map((profile) => {
    const mix = productMix(profile);
    return { profile, mix, machines: machineCount(profile, mix) };
  });
  await prisma.factory.createMany({
    data: plants.map(({ profile, machines }, index) => {
      const firstName = fakerEN_IN.person.firstName();
      const lastName = fakerEN_IN.person.lastName();
      return {
        id: factoryId(index),
        code: profile.code,
        name: profile.name,
        location: profile.location,
        managerName: `${firstName} ${lastName}`,
        managerEmail: `${firstName}.${lastName}@nexora.example`.toLowerCase(),
        monthlyCapacity: Math.round((profile.monthlyTarget * 1.25) / 500) * 500,
        productionLines: profile.lines,
        activeMachines: machines,
        operationalStatus: profile.status,
        commissionedOn: dayToDb(profile.commissionedOn),
      };
    }),
  });

  const reviewers = await seedUsers();

  const totals = { production: 0, targets: 0, equipment: 0, deliveries: 0, quality: 0, inventory: 0 };
  for (const [index, { profile, mix, machines }] of plants.entries()) {
    const data = generateFactory(profile, index, mix, machines, calendar);
    await Promise.all([
      insert(data.production, (rows) => prisma.productionRecord.createMany({ data: rows })),
      insert(data.targets, (rows) => prisma.productionTarget.createMany({ data: rows })),
      insert(data.equipment, (rows) => prisma.equipmentRecord.createMany({ data: rows })),
      insert(data.deliveries, (rows) => prisma.deliveryRecord.createMany({ data: rows })),
      insert(data.quality, (rows) => prisma.qualityRecord.createMany({ data: rows })),
      insert(data.inventory, (rows) => prisma.inventoryRecord.createMany({ data: rows })),
    ]);
    for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += data[key].length;
    console.log(`  ${profile.code} ${profile.name}`);
  }
  await prisma.$executeRaw`ANALYZE`;

  console.log("Running the alert engine over the full history…");
  const alerts = await seedAlerts(calendar, reviewers);
  await evaluateMissingSubmissions();
  console.table({ factories: FACTORIES.length, products: PRODUCTS.length, ...totals, alerts });
  console.log(`Done in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
