import { describe, expect, it } from "vitest";
import { ROLES, can, canAdminister } from "@/lib/permissions";
import { SHIFTS, correctionRefusal, dayTarget, openShifts, shiftTarget } from "@/lib/planning";
import { ENTRY_SCHEMAS } from "@/lib/validations/entries";

describe("targets", () => {
  it("spreads a month over its days, and a day over its shifts, without losing a unit", () => {
    const days = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
    expect(days.reduce((sum, day) => sum + dayTarget(day, 10_003, null), 0)).toBe(10_003);
    expect(SHIFTS.reduce((sum, shift) => sum + shiftTarget(100, shift), 0)).toBe(100);
  });
  it("lets a daily target replace the monthly share, including with 0", () => {
    expect(dayTarget("2026-12-24", 3100, 250)).toBe(250);
    expect(dayTarget("2026-12-24", 3100, 0)).toBe(0);
    expect(dayTarget("2026-12-24", null, null)).toBe(0);
  });
});

describe("shifts", () => {
  it("never mixes a full-day record with shift records", () => {
    expect(openShifts([])).toEqual(["FULL_DAY", "MORNING", "AFTERNOON", "NIGHT"]);
    expect(openShifts(["MORNING"])).toEqual(["AFTERNOON", "NIGHT"]);
    expect(openShifts(["FULL_DAY"])).toEqual([]);
  });
});

describe("correction window", () => {
  const today = "2026-12-24";
  it("is 3 days for submitters and 31 for the factory manager", () => {
    expect(correctionRefusal("PRODUCTION_SUPERVISOR", "2026-12-21", today)).toBeNull();
    expect(correctionRefusal("PRODUCTION_SUPERVISOR", "2026-12-20", today)).toContain("factory manager");
    expect(correctionRefusal("FACTORY_MANAGER", "2026-11-23", today)).toBeNull();
    expect(correctionRefusal("FACTORY_MANAGER", "2026-11-22", today)).toContain("closed");
  });
});

describe("permissions", () => {
  const who = (permission: Parameters<typeof can>[1]) => ROLES.filter((role) => can(role, permission));
  it("keeps targets with management and data entry with the factories", () => {
    expect(who("targets:manage")).toEqual(["SUPER_ADMIN", "MANAGEMENT"]);
    expect(who("submit:production")).toEqual(["FACTORY_MANAGER", "PRODUCTION_SUPERVISOR"]);
    expect(who("submit:quality")).toEqual(["FACTORY_MANAGER", "QUALITY_MANAGER"]);
    expect(who("submit:inventory")).toEqual(["FACTORY_MANAGER", "INVENTORY_MANAGER"]);
    expect(who("records:void")).toEqual(["FACTORY_MANAGER"]);
  });
  it("lets only a super admin administer management", () => {
    expect(canAdminister("MANAGEMENT", "FACTORY_MANAGER")).toBe(true);
    expect(canAdminister("MANAGEMENT", "MANAGEMENT")).toBe(false);
    expect(canAdminister("SUPER_ADMIN", "MANAGEMENT")).toBe(true);
    expect(canAdminister("FACTORY_MANAGER", "QUALITY_MANAGER")).toBe(false);
  });
});

describe("entry rules", () => {
  const fields = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
    result.success ? [] : result.error!.issues.map(({ path }) => path.join("."));
  const minutes = { date: "2026-12-24", availableMinutes: 1000, equipmentStatus: "RUNNING" };

  it("rejects more defects than units, fractions and missing numbers", () => {
    const base = { date: "2026-12-24", productId: "p", shift: "MORNING" };
    const check = (value: object) => fields(ENTRY_SCHEMAS.production.create.safeParse({ ...base, ...value }));
    expect(check({ actualQuantity: 10, defectiveQuantity: 2 })).toEqual([]);
    expect(check({ actualQuantity: 10, defectiveQuantity: 11 })).toEqual(["defectiveQuantity"]);
    expect(check({ actualQuantity: 1.5, defectiveQuantity: 0 })).toEqual(["actualQuantity"]);
    expect(check({ defectiveQuantity: 0 })).toEqual(["actualQuantity"]);
  });
  it("needs a reason for downtime and keeps the minutes consistent", () => {
    const check = (value: object) =>
      fields(ENTRY_SCHEMAS.equipment.create.safeParse({ ...minutes, ...value }));
    expect(check({ operatingMinutes: 900, downtimeMinutes: 100 })).toEqual(["downtimeReason"]);
    expect(check({ operatingMinutes: 900, downtimeMinutes: 200, downtimeReason: "OTHER" })).toEqual([
      "operatingMinutes",
    ]);
  });
  it("ties the delivery date to the dispatch status", () => {
    const order = {
      orderId: "so-1234",
      customerName: "Acme",
      orderedQuantity: 5,
      orderDate: "2026-12-01",
      expectedDate: "2026-12-10",
    };
    const check = (value: object) =>
      fields(ENTRY_SCHEMAS.deliveries.create.safeParse({ ...order, ...value }));
    expect(check({ dispatchStatus: "PENDING", actualDate: "" })).toEqual([]);
    expect(check({ dispatchStatus: "DELIVERED" })).toEqual(["actualDate"]);
    expect(check({ dispatchStatus: "DISPATCHED", actualDate: "2026-12-09" })).toEqual(["actualDate"]);
  });
  it("does not let stock go below zero", () => {
    const result = ENTRY_SCHEMAS.inventory.create.safeParse({
      date: "2026-12-24",
      productId: "p",
      openingQuantity: 5,
      receivedQuantity: 5,
      issuedQuantity: 10,
      damagedQuantity: 1,
    });
    expect(fields(result)).toEqual(["issuedQuantity"]);
  });
});
