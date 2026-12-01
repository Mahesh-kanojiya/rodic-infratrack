-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'CONTRACTOR', 'ENGINEER', 'PROJECT_MANAGER');

-- CreateEnum
CREATE TYPE "RFIStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'REJECTED', 'PARTLY_APPROVED');

-- CreateEnum
CREATE TYPE "ApprovalSegmentStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "InspectionOutcome" AS ENUM ('PENDING', 'PASSED', 'FAILED', 'PARTIAL');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('INFO', 'ACTION_REQUIRED', 'WARNING', 'SUCCESS', 'ERROR');

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactInfo" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "companyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Package" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "startChainage" INTEGER NOT NULL,
    "endChainage" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Package_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PackageAssignment" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "userId" TEXT,
    "companyId" TEXT,
    "role" "UserRole" NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackageAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConstructionLayer" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConstructionLayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RFI" (
    "id" TEXT NOT NULL,
    "rfiNumber" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "revisionNumber" INTEGER NOT NULL DEFAULT 0,
    "parentRfiId" TEXT,
    "rootRfiId" TEXT,
    "packageId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "assignedEngineerId" TEXT,
    "startChainage" INTEGER NOT NULL,
    "endChainage" INTEGER NOT NULL,
    "workLocation" TEXT,
    "description" TEXT,
    "status" "RFIStatus" NOT NULL DEFAULT 'DRAFT',
    "isAtRisk" BOOLEAN NOT NULL DEFAULT false,
    "atRiskReason" TEXT,
    "rejectionReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedAt" TIMESTAMP(3),
    "scheduledAt" TIMESTAMP(3),
    "inspectedAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RFI_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RFIRevision" (
    "id" TEXT NOT NULL,
    "originalRfiId" TEXT NOT NULL,
    "parentRfiId" TEXT NOT NULL,
    "revisedRfiId" TEXT NOT NULL,
    "revisionNumber" INTEGER NOT NULL,
    "rejectedStartChainage" INTEGER NOT NULL,
    "rejectedEndChainage" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RFIRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RFIStatusHistory" (
    "id" TEXT NOT NULL,
    "rfiId" TEXT NOT NULL,
    "fromStatus" "RFIStatus",
    "toStatus" "RFIStatus" NOT NULL,
    "changedById" TEXT NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RFIStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inspection" (
    "id" TEXT NOT NULL,
    "rfiId" TEXT NOT NULL,
    "inspectorId" TEXT NOT NULL,
    "scheduledDate" TIMESTAMP(3) NOT NULL,
    "inspectedAt" TIMESTAMP(3),
    "notes" TEXT,
    "outcome" "InspectionOutcome" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalSegment" (
    "id" TEXT NOT NULL,
    "rfiId" TEXT NOT NULL,
    "inspectionId" TEXT,
    "packageId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "startChainage" INTEGER NOT NULL,
    "endChainage" INTEGER NOT NULL,
    "status" "ApprovalSegmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "approvedById" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedById" TEXT,
    "revokedAt" TIMESTAMP(3),
    "revocationReason" TEXT,

    CONSTRAINT "ApprovalSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RejectionSegment" (
    "id" TEXT NOT NULL,
    "rfiId" TEXT NOT NULL,
    "inspectionId" TEXT,
    "packageId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "startChainage" INTEGER NOT NULL,
    "endChainage" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "rejectedById" TEXT NOT NULL,
    "rejectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RejectionSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyProgressPlan" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "plannedKm" DECIMAL(10,3) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyProgressPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "userRole" TEXT NOT NULL,
    "userEmail" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL DEFAULT 'INFO',
    "entityType" TEXT,
    "entityId" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Company_code_key" ON "Company"("code");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_isActive_idx" ON "User"("role", "isActive");

-- CreateIndex
CREATE INDEX "User_companyId_idx" ON "User"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "Package_code_key" ON "Package"("code");

-- CreateIndex
CREATE INDEX "Package_isActive_idx" ON "Package"("isActive");

-- CreateIndex
CREATE INDEX "PackageAssignment_userId_idx" ON "PackageAssignment"("userId");

-- CreateIndex
CREATE INDEX "PackageAssignment_companyId_idx" ON "PackageAssignment"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "PackageAssignment_packageId_userId_key" ON "PackageAssignment"("packageId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "PackageAssignment_packageId_companyId_key" ON "PackageAssignment"("packageId", "companyId");

-- CreateIndex
CREATE UNIQUE INDEX "ConstructionLayer_code_key" ON "ConstructionLayer"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ConstructionLayer_name_key" ON "ConstructionLayer"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ConstructionLayer_orderIndex_key" ON "ConstructionLayer"("orderIndex");

-- CreateIndex
CREATE UNIQUE INDEX "RFI_rfiNumber_key" ON "RFI"("rfiNumber");

-- CreateIndex
CREATE INDEX "RFI_packageId_layerId_status_idx" ON "RFI"("packageId", "layerId", "status");

-- CreateIndex
CREATE INDEX "RFI_companyId_status_idx" ON "RFI"("companyId", "status");

-- CreateIndex
CREATE INDEX "RFI_assignedEngineerId_status_idx" ON "RFI"("assignedEngineerId", "status");

-- CreateIndex
CREATE INDEX "RFI_rootRfiId_idx" ON "RFI"("rootRfiId");

-- CreateIndex
CREATE INDEX "RFI_submittedAt_idx" ON "RFI"("submittedAt");

-- CreateIndex
CREATE INDEX "RFI_isAtRisk_idx" ON "RFI"("isAtRisk");

-- CreateIndex
CREATE UNIQUE INDEX "RFIRevision_revisedRfiId_key" ON "RFIRevision"("revisedRfiId");

-- CreateIndex
CREATE INDEX "RFIRevision_originalRfiId_idx" ON "RFIRevision"("originalRfiId");

-- CreateIndex
CREATE INDEX "RFIRevision_parentRfiId_idx" ON "RFIRevision"("parentRfiId");

-- CreateIndex
CREATE INDEX "RFIStatusHistory_rfiId_createdAt_idx" ON "RFIStatusHistory"("rfiId", "createdAt");

-- CreateIndex
CREATE INDEX "Inspection_rfiId_idx" ON "Inspection"("rfiId");

-- CreateIndex
CREATE INDEX "Inspection_inspectorId_scheduledDate_idx" ON "Inspection"("inspectorId", "scheduledDate");

-- CreateIndex
CREATE INDEX "ApprovalSegment_packageId_layerId_status_idx" ON "ApprovalSegment"("packageId", "layerId", "status");

-- CreateIndex
CREATE INDEX "ApprovalSegment_rfiId_idx" ON "ApprovalSegment"("rfiId");

-- CreateIndex
CREATE INDEX "ApprovalSegment_approvedAt_idx" ON "ApprovalSegment"("approvedAt");

-- CreateIndex
CREATE INDEX "RejectionSegment_packageId_layerId_idx" ON "RejectionSegment"("packageId", "layerId");

-- CreateIndex
CREATE INDEX "RejectionSegment_rfiId_idx" ON "RejectionSegment"("rfiId");

-- CreateIndex
CREATE INDEX "MonthlyProgressPlan_packageId_month_idx" ON "MonthlyProgressPlan"("packageId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyProgressPlan_packageId_layerId_month_key" ON "MonthlyProgressPlan"("packageId", "layerId", "month");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackageAssignment" ADD CONSTRAINT "PackageAssignment_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackageAssignment" ADD CONSTRAINT "PackageAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackageAssignment" ADD CONSTRAINT "PackageAssignment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFI" ADD CONSTRAINT "RFI_parentRfiId_fkey" FOREIGN KEY ("parentRfiId") REFERENCES "RFI"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFI" ADD CONSTRAINT "RFI_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFI" ADD CONSTRAINT "RFI_layerId_fkey" FOREIGN KEY ("layerId") REFERENCES "ConstructionLayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFI" ADD CONSTRAINT "RFI_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFI" ADD CONSTRAINT "RFI_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFI" ADD CONSTRAINT "RFI_assignedEngineerId_fkey" FOREIGN KEY ("assignedEngineerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFIRevision" ADD CONSTRAINT "RFIRevision_originalRfiId_fkey" FOREIGN KEY ("originalRfiId") REFERENCES "RFI"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFIRevision" ADD CONSTRAINT "RFIRevision_parentRfiId_fkey" FOREIGN KEY ("parentRfiId") REFERENCES "RFI"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFIRevision" ADD CONSTRAINT "RFIRevision_revisedRfiId_fkey" FOREIGN KEY ("revisedRfiId") REFERENCES "RFI"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFIRevision" ADD CONSTRAINT "RFIRevision_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFIStatusHistory" ADD CONSTRAINT "RFIStatusHistory_rfiId_fkey" FOREIGN KEY ("rfiId") REFERENCES "RFI"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RFIStatusHistory" ADD CONSTRAINT "RFIStatusHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_rfiId_fkey" FOREIGN KEY ("rfiId") REFERENCES "RFI"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_inspectorId_fkey" FOREIGN KEY ("inspectorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalSegment" ADD CONSTRAINT "ApprovalSegment_rfiId_fkey" FOREIGN KEY ("rfiId") REFERENCES "RFI"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalSegment" ADD CONSTRAINT "ApprovalSegment_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalSegment" ADD CONSTRAINT "ApprovalSegment_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalSegment" ADD CONSTRAINT "ApprovalSegment_layerId_fkey" FOREIGN KEY ("layerId") REFERENCES "ConstructionLayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalSegment" ADD CONSTRAINT "ApprovalSegment_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalSegment" ADD CONSTRAINT "ApprovalSegment_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RejectionSegment" ADD CONSTRAINT "RejectionSegment_rfiId_fkey" FOREIGN KEY ("rfiId") REFERENCES "RFI"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RejectionSegment" ADD CONSTRAINT "RejectionSegment_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RejectionSegment" ADD CONSTRAINT "RejectionSegment_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RejectionSegment" ADD CONSTRAINT "RejectionSegment_layerId_fkey" FOREIGN KEY ("layerId") REFERENCES "ConstructionLayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RejectionSegment" ADD CONSTRAINT "RejectionSegment_rejectedById_fkey" FOREIGN KEY ("rejectedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyProgressPlan" ADD CONSTRAINT "MonthlyProgressPlan_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyProgressPlan" ADD CONSTRAINT "MonthlyProgressPlan_layerId_fkey" FOREIGN KEY ("layerId") REFERENCES "ConstructionLayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyProgressPlan" ADD CONSTRAINT "MonthlyProgressPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

