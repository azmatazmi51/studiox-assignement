-- CreateEnum
CREATE TYPE "OperationalStatus" AS ENUM ('OPERATIONAL', 'PARTIAL', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('SUPER_ADMIN', 'MANAGEMENT', 'FACTORY_MANAGER', 'PRODUCTION_SUPERVISOR', 'QUALITY_MANAGER', 'INVENTORY_MANAGER');

-- CreateEnum
CREATE TYPE "Shift" AS ENUM ('FULL_DAY', 'MORNING', 'AFTERNOON', 'NIGHT');

-- CreateEnum
CREATE TYPE "TargetPeriod" AS ENUM ('DAILY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('RUNNING', 'PARTIAL', 'BREAKDOWN', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "DowntimeReason" AS ENUM ('BREAKDOWN', 'CHANGEOVER', 'PLANNED_MAINTENANCE', 'MATERIAL_SHORTAGE', 'LABOUR_SHORTAGE', 'POWER_OUTAGE', 'OTHER');

-- CreateEnum
CREATE TYPE "DispatchStatus" AS ENUM ('PENDING', 'DISPATCHED', 'DELIVERED');

-- CreateEnum
CREATE TYPE "RejectionReason" AS ENUM ('SOLDERING', 'COMPONENT_FAILURE', 'DIMENSIONAL', 'COSMETIC', 'FUNCTIONAL_TEST', 'PACKAGING', 'OTHER');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'CORRECT', 'VOID', 'ACKNOWLEDGE', 'RESOLVE');

-- CreateEnum
CREATE TYPE "AuditEntity" AS ENUM ('PRODUCTION', 'EQUIPMENT', 'DELIVERY', 'QUALITY', 'INVENTORY', 'TARGET', 'ALERT', 'THRESHOLD', 'USER');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING', 'ON_TIME', 'LATE');

-- CreateEnum
CREATE TYPE "MetricType" AS ENUM ('PRODUCTION_ACHIEVEMENT', 'EQUIPMENT_UTILIZATION', 'ON_TIME_DELIVERY', 'FIRST_PASS_YIELD', 'INVENTORY_DAYS');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('PRODUCTION_ACHIEVEMENT', 'EQUIPMENT_UTILIZATION', 'ON_TIME_DELIVERY', 'FIRST_PASS_YIELD', 'INVENTORY_DAYS', 'MISSING_SUBMISSION');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ReportingPeriodType" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');

-- CreateTable
CREATE TABLE "Factory" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "managerName" TEXT NOT NULL,
    "managerEmail" TEXT NOT NULL,
    "monthlyCapacity" INTEGER NOT NULL,
    "productionLines" INTEGER NOT NULL,
    "activeMachines" INTEGER NOT NULL,
    "operationalStatus" "OperationalStatus" NOT NULL DEFAULT 'OPERATIONAL',
    "commissionedOn" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Factory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL,
    "idealCycleMinutes" DECIMAL(8,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionRecord" (
    "id" TEXT NOT NULL,
    "factoryId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productionDate" DATE NOT NULL,
    "shift" "Shift" NOT NULL DEFAULT 'FULL_DAY',
    "plannedQuantity" INTEGER NOT NULL,
    "actualQuantity" INTEGER NOT NULL,
    "defectiveQuantity" INTEGER NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ProductionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionTarget" (
    "id" TEXT NOT NULL,
    "factoryId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "targetPeriod" "TargetPeriod" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "targetQuantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ProductionTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentRecord" (
    "id" TEXT NOT NULL,
    "factoryId" TEXT NOT NULL,
    "recordDate" DATE NOT NULL,
    "availableMinutes" INTEGER NOT NULL,
    "operatingMinutes" INTEGER NOT NULL,
    "idealProductionTime" DECIMAL(14,2) NOT NULL,
    "totalUnits" INTEGER NOT NULL,
    "goodUnits" INTEGER NOT NULL,
    "downtimeMinutes" INTEGER NOT NULL,
    "downtimeReason" "DowntimeReason",
    "equipmentStatus" "EquipmentStatus" NOT NULL DEFAULT 'RUNNING',
    "remarks" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EquipmentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryRecord" (
    "id" TEXT NOT NULL,
    "factoryId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "orderDate" DATE NOT NULL,
    "expectedDeliveryDate" DATE NOT NULL,
    "actualDeliveryDate" DATE,
    "deliveryStatus" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "orderedQuantity" INTEGER NOT NULL,
    "dispatchStatus" "DispatchStatus" NOT NULL DEFAULT 'PENDING',
    "remarks" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DeliveryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QualityRecord" (
    "id" TEXT NOT NULL,
    "factoryId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "inspectionDate" DATE NOT NULL,
    "totalInspected" INTEGER NOT NULL,
    "passedFirstTime" INTEGER NOT NULL,
    "defectiveUnits" INTEGER NOT NULL,
    "reworkedUnits" INTEGER NOT NULL,
    "rejectionReasons" "RejectionReason"[],
    "remarks" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "QualityRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryRecord" (
    "id" TEXT NOT NULL,
    "factoryId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "snapshotDate" DATE NOT NULL,
    "openingQuantity" INTEGER NOT NULL,
    "receivedQuantity" INTEGER NOT NULL,
    "issuedQuantity" INTEGER NOT NULL,
    "damagedQuantity" INTEGER NOT NULL DEFAULT 0,
    "closingQuantity" INTEGER NOT NULL,
    "inventoryValue" DECIMAL(16,2) NOT NULL,
    "remarks" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "InventoryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetricThreshold" (
    "id" TEXT NOT NULL,
    "metricType" "MetricType" NOT NULL,
    "targetValue" DECIMAL(8,2) NOT NULL,
    "warningThreshold" DECIMAL(8,2) NOT NULL,
    "criticalThreshold" DECIMAL(8,2) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MetricThreshold_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "factoryId" TEXT NOT NULL,
    "metricType" "AlertType" NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "recommendation" TEXT NOT NULL,
    "periodType" "ReportingPeriodType" NOT NULL,
    "reportingPeriodStart" DATE NOT NULL,
    "reportingPeriodEnd" DATE NOT NULL,
    "evaluatedThrough" DATE NOT NULL,
    "metricValue" DECIMAL(10,2) NOT NULL,
    "thresholdValue" DECIMAL(10,2) NOT NULL,
    "targetQuantity" INTEGER,
    "actualQuantity" INTEGER,
    "shortfallQuantity" INTEGER,
    "fullPeriodTarget" INTEGER,
    "status" "AlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "acknowledgedAt" TIMESTAMPTZ(3),
    "acknowledgedById" TEXT,
    "resolvedAt" TIMESTAMPTZ(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserFactory" (
    "userId" TEXT NOT NULL,
    "factoryId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserFactory_pkey" PRIMARY KEY ("userId","factoryId")
);

-- CreateTable
CREATE TABLE "Session" (
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "factoryId" TEXT,
    "entityType" "AuditEntity" NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "previousValues" JSONB,
    "newValues" JSONB,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Factory_code_key" ON "Factory"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");

-- CreateIndex
CREATE INDEX "ProductionRecord_productionDate_factoryId_idx" ON "ProductionRecord"("productionDate", "factoryId");

-- CreateIndex
CREATE INDEX "ProductionRecord_productId_productionDate_idx" ON "ProductionRecord"("productId", "productionDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionRecord_factoryId_productId_productionDate_shift_key" ON "ProductionRecord"("factoryId", "productId", "productionDate", "shift");

-- CreateIndex
CREATE INDEX "ProductionTarget_targetPeriod_startDate_endDate_idx" ON "ProductionTarget"("targetPeriod", "startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionTarget_factoryId_productId_targetPeriod_startDate_key" ON "ProductionTarget"("factoryId", "productId", "targetPeriod", "startDate");

-- CreateIndex
CREATE INDEX "EquipmentRecord_recordDate_idx" ON "EquipmentRecord"("recordDate");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentRecord_factoryId_recordDate_key" ON "EquipmentRecord"("factoryId", "recordDate");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryRecord_orderId_key" ON "DeliveryRecord"("orderId");

-- CreateIndex
CREATE INDEX "DeliveryRecord_factoryId_actualDeliveryDate_idx" ON "DeliveryRecord"("factoryId", "actualDeliveryDate");

-- CreateIndex
CREATE INDEX "DeliveryRecord_actualDeliveryDate_idx" ON "DeliveryRecord"("actualDeliveryDate");

-- CreateIndex
CREATE INDEX "DeliveryRecord_deliveryStatus_expectedDeliveryDate_idx" ON "DeliveryRecord"("deliveryStatus", "expectedDeliveryDate");

-- CreateIndex
CREATE INDEX "QualityRecord_inspectionDate_factoryId_idx" ON "QualityRecord"("inspectionDate", "factoryId");

-- CreateIndex
CREATE UNIQUE INDEX "QualityRecord_factoryId_productId_inspectionDate_key" ON "QualityRecord"("factoryId", "productId", "inspectionDate");

-- CreateIndex
CREATE INDEX "InventoryRecord_snapshotDate_factoryId_idx" ON "InventoryRecord"("snapshotDate", "factoryId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryRecord_factoryId_productId_snapshotDate_key" ON "InventoryRecord"("factoryId", "productId", "snapshotDate");

-- CreateIndex
CREATE UNIQUE INDEX "MetricThreshold_metricType_key" ON "MetricThreshold"("metricType");

-- CreateIndex
CREATE INDEX "Alert_reportingPeriodStart_reportingPeriodEnd_idx" ON "Alert"("reportingPeriodStart", "reportingPeriodEnd");

-- CreateIndex
CREATE INDEX "Alert_factoryId_status_idx" ON "Alert"("factoryId", "status");

-- CreateIndex
CREATE INDEX "Alert_status_severity_idx" ON "Alert"("status", "severity");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_open_unique" ON "Alert"("factoryId", "metricType", "reportingPeriodStart", "reportingPeriodEnd") WHERE (status <> 'RESOLVED');

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "UserFactory_factoryId_idx" ON "UserFactory"("factoryId");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "audit_logs_entityType_entityId_idx" ON "audit_logs"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_factoryId_createdAt_idx" ON "audit_logs"("factoryId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");

-- AddForeignKey
ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionTarget" ADD CONSTRAINT "ProductionTarget_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionTarget" ADD CONSTRAINT "ProductionTarget_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentRecord" ADD CONSTRAINT "EquipmentRecord_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentRecord" ADD CONSTRAINT "EquipmentRecord_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRecord" ADD CONSTRAINT "DeliveryRecord_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRecord" ADD CONSTRAINT "DeliveryRecord_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityRecord" ADD CONSTRAINT "QualityRecord_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityRecord" ADD CONSTRAINT "QualityRecord_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityRecord" ADD CONSTRAINT "QualityRecord_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRecord" ADD CONSTRAINT "InventoryRecord_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRecord" ADD CONSTRAINT "InventoryRecord_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryRecord" ADD CONSTRAINT "InventoryRecord_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_acknowledgedById_fkey" FOREIGN KEY ("acknowledgedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFactory" ADD CONSTRAINT "UserFactory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFactory" ADD CONSTRAINT "UserFactory_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Rules Prisma cannot express ─────────────────────────────────────────────

-- A full-day record covers all three shifts, so it cannot coexist with a shift record.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_shift_overlap" EXCLUDE USING gist (
  "factoryId" WITH =,
  "productId" WITH =,
  "productionDate" WITH =,
  (CASE "shift"
     WHEN 'FULL_DAY' THEN int4range(0, 3)
     WHEN 'MORNING' THEN int4range(0, 1)
     WHEN 'AFTERNOON' THEN int4range(1, 2)
     ELSE int4range(2, 3)
   END) WITH &&
);

ALTER TABLE "ProductionRecord" ADD CONSTRAINT "ProductionRecord_quantities" CHECK (
  "plannedQuantity" >= 0 AND "defectiveQuantity" >= 0 AND "defectiveQuantity" <= "actualQuantity");
ALTER TABLE "ProductionTarget" ADD CONSTRAINT "ProductionTarget_quantity" CHECK ("targetQuantity" >= 0);
ALTER TABLE "ProductionTarget" ADD CONSTRAINT "ProductionTarget_period" CHECK (
  CASE "targetPeriod"
    WHEN 'DAILY' THEN "startDate" = "endDate"
    ELSE "startDate" = date_trunc('month', "startDate"::timestamp)::date
     AND "endDate" = (date_trunc('month', "startDate"::timestamp) + interval '1 month - 1 day')::date
  END);
ALTER TABLE "EquipmentRecord" ADD CONSTRAINT "EquipmentRecord_minutes" CHECK (
  "availableMinutes" > 0 AND "operatingMinutes" >= 0 AND "downtimeMinutes" >= 0
  AND "operatingMinutes" + "downtimeMinutes" <= "availableMinutes");
ALTER TABLE "DeliveryRecord" ADD CONSTRAINT "DeliveryRecord_dates" CHECK (
  "expectedDeliveryDate" >= "orderDate"
  AND ("dispatchStatus" = 'DELIVERED') = ("actualDeliveryDate" IS NOT NULL)
  AND "orderedQuantity" > 0);
ALTER TABLE "QualityRecord" ADD CONSTRAINT "QualityRecord_units" CHECK (
  "passedFirstTime" >= 0 AND "defectiveUnits" >= 0 AND "reworkedUnits" >= 0
  AND "passedFirstTime" + "defectiveUnits" + "reworkedUnits" <= "totalInspected");
ALTER TABLE "InventoryRecord" ADD CONSTRAINT "InventoryRecord_balance" CHECK (
  "openingQuantity" >= 0 AND "receivedQuantity" >= 0 AND "issuedQuantity" >= 0 AND "damagedQuantity" >= 0
  AND "closingQuantity" >= 0
  AND "closingQuantity" = "openingQuantity" + "receivedQuantity" - "issuedQuantity" - "damagedQuantity");

-- The audit trail can only grow.
CREATE FUNCTION reject_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END $$;
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION reject_audit_change();
