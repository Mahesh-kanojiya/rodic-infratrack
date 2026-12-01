import {
  ApprovalSegmentStatus,
  InspectionOutcome,
  NotificationType,
  RFIStatus,
  UserRole,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/modules/auth/password";

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function hoursAgo(hours: number): Date {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

export async function seedDatabase(options?: { reset?: boolean }) {
  const shouldReset = options?.reset ?? false;

  if (!shouldReset) {
    const existingCount = await prisma.user.count();
    if (existingCount > 0) {
      return { skipped: true, message: "Database already seeded." };
    }
  }

  // Clear all tables cleanly in dependency order when resetting or fresh-seeding
  await prisma.$transaction(async (tx) => {
    await tx.notification.deleteMany();
    await tx.auditLog.deleteMany();
    await tx.monthlyProgressPlan.deleteMany();
    await tx.approvalSegment.deleteMany();
    await tx.rejectionSegment.deleteMany();
    await tx.inspection.deleteMany();
    await tx.rFIStatusHistory.deleteMany();
    await tx.rFIRevision.deleteMany();
    await tx.rFI.deleteMany();
    await tx.packageAssignment.deleteMany();
    await tx.package.deleteMany();
    await tx.constructionLayer.deleteMany();
    await tx.user.deleteMany();
    await tx.company.deleteMany();
  });

  const passwordHash = await hashPassword("Rodic@2026");

  // 1. Construction Layers (exact required order 1..6)
  const layersData = [
    { code: "EMBANKMENT", name: "Embankment", orderIndex: 1, description: "Compacted earthwork embankment layer" },
    { code: "SUBGRADE", name: "Subgrade", orderIndex: 2, description: "Prepared and compacted subgrade (500mm)" },
    { code: "GSB", name: "GSB", orderIndex: 3, description: "Granular Sub-Base course" },
    { code: "WMM", name: "WMM", orderIndex: 4, description: "Wet Mix Macadam base course" },
    { code: "DBM", name: "DBM", orderIndex: 5, description: "Dense Bituminous Macadam binder course" },
    { code: "BC", name: "BC", orderIndex: 6, description: "Bituminous Concrete wearing course" },
  ];

  const layers: Record<string, { id: string; code: string; name: string }> = {};
  for (const l of layersData) {
    const created = await prisma.constructionLayer.create({ data: l });
    layers[l.code] = created;
  }

  // 2. Companies
  const apexCompany = await prisma.company.create({
    data: {
      code: "APEX-INFRA",
      name: "Apex Highway Infra Pvt. Ltd.",
      contactInfo: "projects@apexhighway.in",
    },
  });

  const bharatCompany = await prisma.company.create({
    data: {
      code: "BHARAT-CIVIL",
      name: "Bharat Roadways & Civil Works",
      contactInfo: "ops@bharatroadways.in",
    },
  });

  // 3. Users (all 4 roles)
  const admin = await prisma.user.create({
    data: {
      email: "admin@rodic.com",
      name: "Rajesh Sharma",
      passwordHash,
      role: UserRole.ADMIN,
    },
  });

  const contractor1 = await prisma.user.create({
    data: {
      email: "contractor@rodic.com",
      name: "Vikram Patel",
      passwordHash,
      role: UserRole.CONTRACTOR,
      companyId: apexCompany.id,
    },
  });

  const contractor2 = await prisma.user.create({
    data: {
      email: "contractor2@rodic.com",
      name: "Suresh Nair",
      passwordHash,
      role: UserRole.CONTRACTOR,
      companyId: bharatCompany.id,
    },
  });

  const engineer1 = await prisma.user.create({
    data: {
      email: "engineer1@rodic.com",
      name: "Ananya Iyer",
      passwordHash,
      role: UserRole.ENGINEER,
    },
  });

  const engineer2 = await prisma.user.create({
    data: {
      email: "engineer2@rodic.com",
      name: "Karthik Reddy",
      passwordHash,
      role: UserRole.ENGINEER,
    },
  });

  const pm = await prisma.user.create({
    data: {
      email: "pm@rodic.com",
      name: "Meera Deshmukh",
      passwordHash,
      role: UserRole.PROJECT_MANAGER,
    },
  });

  // 4. Road Packages (3 packages, default 20 km)
  const pkg1 = await prisma.package.create({
    data: {
      code: "PKG-1",
      name: "NH-48 Corridor — Package 1",
      description: "Main carriageway widening & 6-layer pavement (Ch 0+000 to 20+000)",
      startChainage: 0,
      endChainage: 20000,
    },
  });

  const pkg2 = await prisma.package.create({
    data: {
      code: "PKG-2",
      name: "NH-48 Corridor — Package 2",
      description: "Bypass & viaduct approaches (Ch 20+000 to 40+000)",
      startChainage: 20000,
      endChainage: 40000,
    },
  });

  const pkg3 = await prisma.package.create({
    data: {
      code: "PKG-3",
      name: "Expressway Spur — Package 3",
      description: "Industrial feeder spur road (Ch 0+000 to 20+000)",
      startChainage: 0,
      endChainage: 20000,
    },
  });

  // 5. Package Assignments
  await prisma.packageAssignment.createMany({
    data: [
      { packageId: pkg1.id, companyId: apexCompany.id, role: UserRole.CONTRACTOR },
      { packageId: pkg1.id, userId: engineer1.id, role: UserRole.ENGINEER },
      { packageId: pkg1.id, userId: engineer2.id, role: UserRole.ENGINEER },
      { packageId: pkg1.id, userId: pm.id, role: UserRole.PROJECT_MANAGER },

      { packageId: pkg2.id, companyId: bharatCompany.id, role: UserRole.CONTRACTOR },
      { packageId: pkg2.id, userId: engineer1.id, role: UserRole.ENGINEER },
      { packageId: pkg2.id, userId: engineer2.id, role: UserRole.ENGINEER },
      { packageId: pkg2.id, userId: pm.id, role: UserRole.PROJECT_MANAGER },

      { packageId: pkg3.id, companyId: apexCompany.id, role: UserRole.CONTRACTOR },
      { packageId: pkg3.id, userId: engineer2.id, role: UserRole.ENGINEER },
      { packageId: pkg3.id, userId: pm.id, role: UserRole.PROJECT_MANAGER },
    ],
  });

  // Helper to create an approved RFI cleanly
  async function seedApprovedRfi(params: {
    pkg: { id: string; code: string };
    layerCode: string;
    seq: number;
    companyId: string;
    createdById: string;
    engineerId: string;
    start: number;
    end: number;
    approvedAt: Date;
    description: string;
  }) {
    const rfiNumber = `${params.pkg.code}/${params.layerCode}/${String(params.seq).padStart(4, "0")}`;
    const submittedAt = new Date(params.approvedAt.getTime() - 48 * 3600 * 1000);
    const inspectedAt = new Date(params.approvedAt.getTime() - 12 * 3600 * 1000);

    const rfi = await prisma.rFI.create({
      data: {
        rfiNumber,
        sequenceNumber: params.seq,
        revisionNumber: 0,
        packageId: params.pkg.id,
        layerId: layers[params.layerCode].id,
        companyId: params.companyId,
        createdById: params.createdById,
        assignedEngineerId: params.engineerId,
        startChainage: params.start,
        endChainage: params.end,
        workLocation: "Full Width (LHS + RHS)",
        description: params.description,
        status: RFIStatus.APPROVED,
        submittedAt,
        scheduledAt: inspectedAt,
        inspectedAt,
        decidedAt: params.approvedAt,
      },
    });
    await prisma.rFI.update({ where: { id: rfi.id }, data: { rootRfiId: rfi.id } });

    const insp = await prisma.inspection.create({
      data: {
        rfiId: rfi.id,
        inspectorId: params.engineerId,
        scheduledDate: inspectedAt,
        inspectedAt,
        outcome: InspectionOutcome.PASSED,
        notes: "Field density & level checks passed within MoRTH tolerances.",
      },
    });

    await prisma.approvalSegment.create({
      data: {
        rfiId: rfi.id,
        inspectionId: insp.id,
        packageId: params.pkg.id,
        layerId: layers[params.layerCode].id,
        startChainage: params.start,
        endChainage: params.end,
        status: ApprovalSegmentStatus.ACTIVE,
        approvedById: params.engineerId,
        approvedAt: params.approvedAt,
      },
    });

    await prisma.rFIStatusHistory.createMany({
      data: [
        { rfiId: rfi.id, fromStatus: null, toStatus: RFIStatus.SUBMITTED, changedById: params.createdById, comment: "Submitted for inspection", createdAt: submittedAt },
        { rfiId: rfi.id, fromStatus: RFIStatus.SUBMITTED, toStatus: RFIStatus.SCHEDULED, changedById: params.engineerId, comment: "Scheduled inspection", createdAt: inspectedAt },
        { rfiId: rfi.id, fromStatus: RFIStatus.SCHEDULED, toStatus: RFIStatus.APPROVED, changedById: params.engineerId, comment: "Approved full stretch", createdAt: params.approvedAt },
      ],
    });

    return rfi;
  }

  // -------------------------------------------------------------------------
  // PKG-1: Exact Rodic Panel Test Scenario Setup
  // - Embankment 0+000 to 12+000 Approved (55 days ago)
  // - Subgrade 0+000 to 12+000 Approved (38 days ago -> triggers 30-day stuck stretch on unstarted GSB stretches)
  // - GSB Approved: 0+000 to 2+000, 10+000 to 10+500, 10+700 to 11+000
  // - WMM: 0.0 km approved initially!
  //   - WMM/0001 (0+000 to 1+000) is INSPECTED (ready for Test 3 concurrent engineer approval)
  //   - WMM/0002 (1+000 to 2+000) is SUBMITTED 72h ago (triggers 48h overdue alert)
  //   - 10+000 to 11+000 is open for Test 1 (reject 10+500..10+700) and Test 2 (partial approve 10+000..10+300 = 0.3 km)
  // -------------------------------------------------------------------------
  await seedApprovedRfi({
    pkg: pkg1,
    layerCode: "EMBANKMENT",
    seq: 1,
    companyId: apexCompany.id,
    createdById: contractor1.id,
    engineerId: engineer1.id,
    start: 0,
    end: 12000,
    approvedAt: daysAgo(55),
    description: "Embankment filling & compaction 97% MDD",
  });

  await seedApprovedRfi({
    pkg: pkg1,
    layerCode: "SUBGRADE",
    seq: 1,
    companyId: apexCompany.id,
    createdById: contractor1.id,
    engineerId: engineer1.id,
    start: 0,
    end: 12000,
    approvedAt: daysAgo(38),
    description: "500mm Subgrade CBR > 8% compaction cleared",
  });

  await seedApprovedRfi({
    pkg: pkg1,
    layerCode: "GSB",
    seq: 1,
    companyId: apexCompany.id,
    createdById: contractor1.id,
    engineerId: engineer1.id,
    start: 0,
    end: 2000,
    approvedAt: daysAgo(15),
    description: "GSB Grading-I laying & rolling 200mm thick",
  });

  // Panel Scenario GSB Segments: 10+000 to 10+500 and 10+700 to 11+000
  await seedApprovedRfi({
    pkg: pkg1,
    layerCode: "GSB",
    seq: 2,
    companyId: apexCompany.id,
    createdById: contractor1.id,
    engineerId: engineer1.id,
    start: 10000,
    end: 10500,
    approvedAt: daysAgo(10),
    description: "GSB stretch A (10+000 to 10+500) density approved",
  });

  await seedApprovedRfi({
    pkg: pkg1,
    layerCode: "GSB",
    seq: 3,
    companyId: apexCompany.id,
    createdById: contractor1.id,
    engineerId: engineer2.id,
    start: 10700,
    end: 11000,
    approvedAt: daysAgo(10),
    description: "GSB stretch B (10+700 to 11+000) density approved",
  });

  // PKG-1 WMM/0001: INSPECTED (0+000 to 1+000) -> ready for Test 3 Concurrent Approval
  const wmmInspected = await prisma.rFI.create({
    data: {
      rfiNumber: "PKG-1/WMM/0001",
      sequenceNumber: 1,
      revisionNumber: 0,
      packageId: pkg1.id,
      layerId: layers.WMM.id,
      companyId: apexCompany.id,
      createdById: contractor1.id,
      assignedEngineerId: engineer1.id,
      startChainage: 0,
      endChainage: 1000,
      workLocation: "LHS Carriageway",
      description: "WMM 250mm compacted base ready for final engineer approval (Test 3 concurrency target)",
      status: RFIStatus.INSPECTED,
      submittedAt: daysAgo(3),
      scheduledAt: daysAgo(2),
      inspectedAt: hoursAgo(6),
    },
  });
  await prisma.rFI.update({ where: { id: wmmInspected.id }, data: { rootRfiId: wmmInspected.id } });
  await prisma.inspection.create({
    data: {
      rfiId: wmmInspected.id,
      inspectorId: engineer1.id,
      scheduledDate: daysAgo(2),
      inspectedAt: hoursAgo(6),
      outcome: InspectionOutcome.PENDING,
      notes: "Field inspection finished; awaiting sign-off decision.",
    },
  });
  await prisma.rFIStatusHistory.createMany({
    data: [
      { rfiId: wmmInspected.id, fromStatus: null, toStatus: RFIStatus.SUBMITTED, changedById: contractor1.id, comment: "Submitted WMM RFI", createdAt: daysAgo(3) },
      { rfiId: wmmInspected.id, fromStatus: RFIStatus.SUBMITTED, toStatus: RFIStatus.SCHEDULED, changedById: engineer1.id, comment: "Inspection scheduled", createdAt: daysAgo(2) },
      { rfiId: rfiIdOr(wmmInspected.id), fromStatus: RFIStatus.SCHEDULED, toStatus: RFIStatus.INSPECTED, changedById: engineer1.id, comment: "Field inspection recorded", createdAt: hoursAgo(6) },
    ],
  });

  // PKG-1 WMM/0002: SUBMITTED 72 hours ago -> triggers 48h inspection overdue
  const wmmOverdue = await prisma.rFI.create({
    data: {
      rfiNumber: "PKG-1/WMM/0002",
      sequenceNumber: 2,
      revisionNumber: 0,
      packageId: pkg1.id,
      layerId: layers.WMM.id,
      companyId: apexCompany.id,
      createdById: contractor1.id,
      startChainage: 1000,
      endChainage: 2000,
      workLocation: "Full Width",
      description: "WMM laying completed; awaiting inspection scheduling",
      status: RFIStatus.SUBMITTED,
      submittedAt: hoursAgo(72),
    },
  });
  await prisma.rFI.update({ where: { id: wmmOverdue.id }, data: { rootRfiId: wmmOverdue.id } });
  await prisma.rFIStatusHistory.create({
    data: {
      rfiId: wmmOverdue.id,
      fromStatus: null,
      toStatus: RFIStatus.SUBMITTED,
      changedById: contractor1.id,
      comment: "Submitted for inspection",
      createdAt: hoursAgo(72),
    },
  });

  // -------------------------------------------------------------------------
  // PKG-2 (Ch 20+000 to 40+000): Full multi-layer progress, Partial Approval + Revision, and DBM/BC
  // -------------------------------------------------------------------------
  await seedApprovedRfi({ pkg: pkg2, layerCode: "EMBANKMENT", seq: 1, companyId: bharatCompany.id, createdById: contractor2.id, engineerId: engineer1.id, start: 20000, end: 30000, approvedAt: daysAgo(85), description: "Embankment Pkg-2 Phase A" });
  await seedApprovedRfi({ pkg: pkg2, layerCode: "SUBGRADE", seq: 1, companyId: bharatCompany.id, createdById: contractor2.id, engineerId: engineer1.id, start: 20000, end: 28000, approvedAt: daysAgo(65), description: "Subgrade Pkg-2 Phase A" });
  await seedApprovedRfi({ pkg: pkg2, layerCode: "GSB", seq: 1, companyId: bharatCompany.id, createdById: contractor2.id, engineerId: engineer2.id, start: 20000, end: 26000, approvedAt: daysAgo(45), description: "GSB Pkg-2 Phase A" });
  await seedApprovedRfi({ pkg: pkg2, layerCode: "WMM", seq: 1, companyId: bharatCompany.id, createdById: contractor2.id, engineerId: engineer1.id, start: 20000, end: 24500, approvedAt: daysAgo(28), description: "WMM Pkg-2 Phase A" });
  await seedApprovedRfi({ pkg: pkg2, layerCode: "DBM", seq: 1, companyId: bharatCompany.id, createdById: contractor2.id, engineerId: engineer2.id, start: 20000, end: 23000, approvedAt: daysAgo(14), description: "DBM 60mm binder course" });
  await seedApprovedRfi({ pkg: pkg2, layerCode: "BC", seq: 1, companyId: bharatCompany.id, createdById: contractor2.id, engineerId: engineer1.id, start: 20000, end: 21500, approvedAt: daysAgo(5), description: "BC 40mm wearing course" });

  // Partly approved DBM on PKG-2 (23+000 to 24+500 -> approved 23+000 to 24+000, rejected 24+000 to 24+500 + Revision R1)
  const pkg2DbmPartial = await prisma.rFI.create({
    data: {
      rfiNumber: "PKG-2/DBM/0002",
      sequenceNumber: 2,
      revisionNumber: 0,
      packageId: pkg2.id,
      layerId: layers.DBM.id,
      companyId: bharatCompany.id,
      createdById: contractor2.id,
      assignedEngineerId: engineer2.id,
      startChainage: 23000,
      endChainage: 24500,
      workLocation: "RHS Carriageway",
      description: "DBM binder stretch 23+000 to 24+500",
      status: RFIStatus.PARTLY_APPROVED,
      rejectionReason: "24+000 to 24+500: Low bitumen content & surface segregation observed",
      submittedAt: daysAgo(12),
      scheduledAt: daysAgo(11),
      inspectedAt: daysAgo(10),
      decidedAt: daysAgo(10),
    },
  });
  await prisma.rFI.update({ where: { id: pkg2DbmPartial.id }, data: { rootRfiId: pkg2DbmPartial.id } });
  const inspPartial = await prisma.inspection.create({
    data: {
      rfiId: pkg2DbmPartial.id,
      inspectorId: engineer2.id,
      scheduledDate: daysAgo(11),
      inspectedAt: daysAgo(10),
      outcome: InspectionOutcome.PARTIAL,
      notes: "Core density passed up to 24+000; segregation beyond 24+000.",
    },
  });
  await prisma.approvalSegment.create({
    data: {
      rfiId: pkg2DbmPartial.id,
      inspectionId: inspPartial.id,
      packageId: pkg2.id,
      layerId: layers.DBM.id,
      startChainage: 23000,
      endChainage: 24000,
      status: ApprovalSegmentStatus.ACTIVE,
      approvedById: engineer2.id,
      approvedAt: daysAgo(10),
    },
  });
  await prisma.rejectionSegment.create({
    data: {
      rfiId: pkg2DbmPartial.id,
      inspectionId: inspPartial.id,
      packageId: pkg2.id,
      layerId: layers.DBM.id,
      startChainage: 24000,
      endChainage: 24500,
      reason: "Low bitumen content & surface segregation observed",
      rejectedById: engineer2.id,
      rejectedAt: daysAgo(10),
    },
  });
  const pkg2DbmRev1 = await prisma.rFI.create({
    data: {
      rfiNumber: "PKG-2/DBM/0002/R1",
      sequenceNumber: 2,
      revisionNumber: 1,
      parentRfiId: pkg2DbmPartial.id,
      rootRfiId: pkg2DbmPartial.id,
      packageId: pkg2.id,
      layerId: layers.DBM.id,
      companyId: bharatCompany.id,
      createdById: contractor2.id,
      assignedEngineerId: engineer2.id,
      startChainage: 24000,
      endChainage: 24500,
      workLocation: "RHS Carriageway",
      description: "Milled & relaid DBM corrective revision for 24+000 to 24+500",
      status: RFIStatus.SCHEDULED,
      submittedAt: hoursAgo(60),
      scheduledAt: hoursAgo(12),
    },
  });
  await prisma.rFIRevision.create({
    data: {
      originalRfiId: pkg2DbmPartial.id,
      parentRfiId: pkg2DbmPartial.id,
      revisedRfiId: pkg2DbmRev1.id,
      revisionNumber: 1,
      rejectedStartChainage: 24000,
      rejectedEndChainage: 24500,
      reason: "Low bitumen content & surface segregation observed",
      createdById: contractor2.id,
    },
  });

  // -------------------------------------------------------------------------
  // PKG-3 (Ch 0+000 to 20+000): Early earthwork & GSB progress
  // -------------------------------------------------------------------------
  await seedApprovedRfi({ pkg: pkg3, layerCode: "EMBANKMENT", seq: 1, companyId: apexCompany.id, createdById: contractor1.id, engineerId: engineer2.id, start: 0, end: 8000, approvedAt: daysAgo(50), description: "Embankment Spur Ch 0+000 to 8+000" });
  await seedApprovedRfi({ pkg: pkg3, layerCode: "SUBGRADE", seq: 1, companyId: apexCompany.id, createdById: contractor1.id, engineerId: engineer2.id, start: 0, end: 5000, approvedAt: daysAgo(20), description: "Subgrade Spur Ch 0+000 to 5+000" });
  await seedApprovedRfi({ pkg: pkg3, layerCode: "GSB", seq: 1, companyId: apexCompany.id, createdById: contractor1.id, engineerId: engineer2.id, start: 0, end: 2500, approvedAt: daysAgo(8), description: "GSB Spur Ch 0+000 to 2+500" });

  // -------------------------------------------------------------------------
  // Monthly Progress Plans (for Planned vs Actual Dashboard)
  // -------------------------------------------------------------------------
  const now = new Date();
  const months: string[] = [];
  for (let offset = -3; offset <= 1; offset++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
    months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }

  const planSeeds: Array<{ pkgId: string; layerCode: string; vals: number[] }> = [
    { pkgId: pkg1.id, layerCode: "EMBANKMENT", vals: [4.0, 4.0, 4.0, 3.0, 3.0] },
    { pkgId: pkg1.id, layerCode: "SUBGRADE", vals: [3.0, 4.0, 4.0, 3.0, 3.0] },
    { pkgId: pkg1.id, layerCode: "GSB", vals: [1.0, 2.0, 2.5, 3.0, 3.0] },
    { pkgId: pkg1.id, layerCode: "WMM", vals: [0.0, 1.0, 2.0, 2.5, 3.0] },
    { pkgId: pkg1.id, layerCode: "DBM", vals: [0.0, 0.0, 1.0, 2.0, 2.5] },
    { pkgId: pkg1.id, layerCode: "BC", vals: [0.0, 0.0, 0.5, 1.5, 2.0] },

    { pkgId: pkg2.id, layerCode: "EMBANKMENT", vals: [3.5, 3.5, 3.0, 3.0, 3.0] },
    { pkgId: pkg2.id, layerCode: "SUBGRADE", vals: [2.5, 3.0, 2.5, 3.0, 3.0] },
    { pkgId: pkg2.id, layerCode: "GSB", vals: [1.5, 2.0, 2.5, 2.5, 2.5] },
    { pkgId: pkg2.id, layerCode: "WMM", vals: [1.0, 1.5, 2.0, 2.0, 2.5] },
    { pkgId: pkg2.id, layerCode: "DBM", vals: [0.5, 1.0, 1.5, 2.0, 2.0] },
    { pkgId: pkg2.id, layerCode: "BC", vals: [0.0, 0.5, 1.0, 1.5, 1.5] },
  ];

  for (const ps of planSeeds) {
    for (let i = 0; i < months.length; i++) {
      await prisma.monthlyProgressPlan.create({
        data: {
          packageId: ps.pkgId,
          layerId: layers[ps.layerCode].id,
          month: months[i],
          plannedKm: ps.vals[i],
          createdById: pm.id,
        },
      });
    }
  }

  // -------------------------------------------------------------------------
  // Seed Audit Logs & Notifications
  // -------------------------------------------------------------------------
  await prisma.auditLog.createMany({
    data: [
      {
        userId: admin.id,
        userRole: admin.role,
        userEmail: admin.email,
        entityType: "System",
        entityId: "DEMO_SEED",
        action: "DEMO_DATASET_INITIALIZED",
        newValue: { packages: ["PKG-1", "PKG-2", "PKG-3"], panelScenarioReady: true },
      },
      {
        userId: engineer1.id,
        userRole: engineer1.role,
        userEmail: engineer1.email,
        entityType: "RFI",
        entityId: "PKG-1/GSB/0002",
        action: "RFI_APPROVE_FULL",
        newValue: { range: "10+000 to 10+500", layer: "GSB" },
      },
      {
        userId: engineer2.id,
        userRole: engineer2.role,
        userEmail: engineer2.email,
        entityType: "RFI",
        entityId: "PKG-1/GSB/0003",
        action: "RFI_APPROVE_FULL",
        newValue: { range: "10+700 to 11+000", layer: "GSB" },
      },
      {
        userId: engineer2.id,
        userRole: engineer2.role,
        userEmail: engineer2.email,
        entityType: "RFI",
        entityId: pkg2DbmPartial.id,
        action: "RFI_PARTIAL_APPROVAL",
        newValue: { approved: "23+000 to 24+000", rejected: "24+000 to 24+500", revision: "PKG-2/DBM/0002/R1" },
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: engineer1.id,
        title: "Overdue RFI Awaiting Inspection",
        message: "PKG-1/WMM/0002 (1+000 to 2+000) has been waiting > 48 hours for inspection scheduling.",
        type: NotificationType.WARNING,
        entityType: "RFI",
        entityId: wmmOverdue.id,
      },
      {
        userId: engineer2.id,
        title: "RFI Ready for Final Sign-Off",
        message: "PKG-1/WMM/0001 (0+000 to 1+000) is INSPECTED and ready for approval.",
        type: NotificationType.ACTION_REQUIRED,
        entityType: "RFI",
        entityId: wmmInspected.id,
      },
      {
        userId: contractor2.id,
        title: "Partial Approval & Revision Created",
        message: "PKG-2/DBM/0002 approved 23+000 to 24+000. Revision PKG-2/DBM/0002/R1 created for 24+000 to 24+500.",
        type: NotificationType.INFO,
        entityType: "RFI",
        entityId: pkg2DbmRev1.id,
      },
      {
        userId: pm.id,
        title: "Stuck Stretch Alert on PKG-1",
        message: "Subgrade approved > 30 days ago on PKG-1 (2+000 to 10+000) with GSB not yet started.",
        type: NotificationType.WARNING,
        entityType: "Package",
        entityId: pkg1.id,
      },
    ],
  });

  return { skipped: false, message: "Rodic InfraTrack demo dataset seeded successfully." };
}

function rfiIdOr(id: string) {
  return id;
}
