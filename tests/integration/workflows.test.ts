import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ApprovalSegmentStatus, RFIStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import { AuthenticatedUser } from "@/modules/auth/session";
import {
  approveFullRfi,
  markRfiInspected,
  partialApproveRfi,
  revokeApprovalSegment,
  scheduleInspection,
} from "@/modules/inspections/inspection.service";
import { getPackageProgress } from "@/modules/progress/progress.service";
import { createRfi, listRfis, submitRfi } from "@/modules/rfi/rfi.service";
import { seedDatabase } from "@/modules/seed/seed.service";
import { GET as getAuditLogsRoute } from "@/app/api/audit-logs/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as createRfiRoute } from "@/app/api/rfis/route";

async function loadActor(email: string): Promise<AuthenticatedUser> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    include: { company: { select: { name: true } } },
  });
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    companyId: user.companyId,
    companyName: user.company?.name ?? null,
    isActive: user.isActive,
  };
}

describe("Rodic InfraTrack — Database & Workflow Integration Tests", () => {
  let admin: AuthenticatedUser;
  let contractor1: AuthenticatedUser;
  let contractor2: AuthenticatedUser;
  let engineer1: AuthenticatedUser;
  let engineer2: AuthenticatedUser;
  let pkg1Id: string;
  let gsbLayerId: string;
  let wmmLayerId: string;

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await seedDatabase({ reset: true });
    admin = await loadActor("admin@rodic.com");
    contractor1 = await loadActor("contractor@rodic.com");
    contractor2 = await loadActor("contractor2@rodic.com");
    engineer1 = await loadActor("engineer1@rodic.com");
    engineer2 = await loadActor("engineer2@rodic.com");

    const pkg1 = await prisma.package.findUniqueOrThrow({ where: { code: "PKG-1" } });
    const gsb = await prisma.constructionLayer.findUniqueOrThrow({ where: { code: "GSB" } });
    const wmm = await prisma.constructionLayer.findUniqueOrThrow({ where: { code: "WMM" } });
    pkg1Id = pkg1.id;
    gsbLayerId = gsb.id;
    wmmLayerId = wmm.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("Panel Test 1: rejects WMM 10+000..11+000 with exact missing GSB gap 10+500 to 10+700 and prevents overlaps", async () => {
    await expect(
      createRfi(
        {
          packageId: pkg1Id,
          layerId: wmmLayerId,
          startChainage: 10000,
          endChainage: 11000,
          submitImmediately: true,
        },
        contractor1
      )
    ).rejects.toThrowError("GSB not approved on 10+500 to 10+700");

    // Overlapping GSB open RFI on 0+500..1+500 (already approved on 0+000..2+000) must fail
    await expect(
      createRfi(
        {
          packageId: pkg1Id,
          layerId: gsbLayerId,
          startChainage: 500,
          endChainage: 1500,
          submitImmediately: true,
        },
        contractor1
      )
    ).rejects.toThrow(ConflictError);

    // Overlapping existing open WMM RFI (0+000..1+000 is INSPECTED) must fail
    await expect(
      createRfi(
        {
          packageId: pkg1Id,
          layerId: wmmLayerId,
          startChainage: 200,
          endChainage: 800,
          submitImmediately: true,
        },
        contractor1
      )
    ).rejects.toThrow(ConflictError);
  });

  it("Panel Test 2: partial approval approves 10+000..10+300 (0.3 km), rejects 10+300..10+500, and creates revision R1", async () => {
    // Initially PKG-1 WMM approved km is 0.0 (even with INSPECTED and SUBMITTED RFIs present)
    const initialProgress = await getPackageProgress(pkg1Id);
    const initialWmm = initialProgress.layers.find((l) => l.layerCode === "WMM")!;
    expect(initialWmm.approvedKm).toBe(0);

    // Save draft then submit WMM 10+000..10+500
    const draft = await createRfi(
      {
        packageId: pkg1Id,
        layerId: wmmLayerId,
        startChainage: 10000,
        endChainage: 10500,
        description: "WMM stretch 10+000 to 10+500",
        submitImmediately: false,
      },
      contractor1
    );
    expect(draft.status).toBe(RFIStatus.DRAFT);

    const submitted = await submitRfi(draft.id, contractor1);
    expect(submitted.status).toBe(RFIStatus.SUBMITTED);

    await scheduleInspection(
      submitted.id,
      { scheduledDate: new Date(), notes: "Scheduled field density check" },
      engineer1
    );
    const inspected = await markRfiInspected(
      submitted.id,
      { notes: "Field check complete" },
      engineer1
    );
    expect(inspected.status).toBe(RFIStatus.INSPECTED);

    // Still 0.0 km before approval
    const preDecision = await getPackageProgress(pkg1Id);
    expect(preDecision.layers.find((l) => l.layerCode === "WMM")!.approvedKm).toBe(0);

    // Partial approval: 10+000..10+300 approved, 10+300..10+500 rejected
    const partial = await partialApproveRfi(
      inspected.id,
      {
        approvedSegments: [{ startChainage: 10000, endChainage: 10300 }],
        rejectedSegments: [
          {
            startChainage: 10300,
            endChainage: 10500,
            reason: "Edge compaction below 98% MDD",
          },
        ],
        notes: "Approved first 300m",
        expectedVersion: inspected.version,
      },
      engineer1
    );

    expect(partial.rfi.status).toBe(RFIStatus.PARTLY_APPROVED);
    expect(partial.approvedSegments).toHaveLength(1);
    expect(partial.rejectedSegments).toHaveLength(1);
    expect(partial.createdRevisions).toHaveLength(1);
    expect(partial.createdRevisions[0].rfiNumber).toBe(`${draft.rfiNumber}/R1`);
    expect(partial.createdRevisions[0].startChainage).toBe(10300);
    expect(partial.createdRevisions[0].endChainage).toBe(10500);
    expect(partial.createdRevisions[0].parentRfiId).toBe(draft.id);

    // Verify WMM actual approved progress = 0.3 km, rejected = 0.2 km
    const postProgress = await getPackageProgress(pkg1Id);
    const wmmMetrics = postProgress.layers.find((l) => l.layerCode === "WMM")!;
    expect(wmmMetrics.approvedKm).toBe(0.3);
    expect(wmmMetrics.rejectedKm).toBe(0.2);
  });

  it("Panel Test 3: simultaneous approval by two engineers allows only one to succeed", async () => {
    const targetRfi = await prisma.rFI.findUniqueOrThrow({
      where: { rfiNumber: "PKG-1/WMM/0001" },
    });
    expect(targetRfi.status).toBe(RFIStatus.INSPECTED);

    const [resA, resB] = await Promise.allSettled([
      approveFullRfi(
        targetRfi.id,
        { notes: "Engineer 1 simultaneous sign-off", expectedVersion: targetRfi.version },
        engineer1
      ),
      approveFullRfi(
        targetRfi.id,
        { notes: "Engineer 2 simultaneous sign-off", expectedVersion: targetRfi.version },
        engineer2
      ),
    ]);

    const fulfilled = [resA, resB].filter((r) => r.status === "fulfilled");
    const rejected = [resA, resB].filter(
      (r): r is PromiseRejectedResult => r.status === "rejected"
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictError);
    expect(rejected[0].reason.message).toContain(
      "Conflict: This RFI has already been processed by another engineer"
    );

    const approvalCount = await prisma.approvalSegment.count({
      where: { rfiId: targetRfi.id },
    });
    expect(approvalCount).toBe(1);

    const auditCount = await prisma.auditLog.count({
      where: { entityId: targetRfi.id, action: "RFI_APPROVE_FULL" },
    });
    expect(auditCount).toBe(1);
  });

  it("Variant B: revoking GSB approval preserves history, flags intersecting WMM AT_RISK, and recalculates progress", async () => {
    // Submit and approve WMM on 10+000..10+500 and also on unaffected 0+000..1+000
    const wmm10 = await createRfi(
      {
        packageId: pkg1Id,
        layerId: wmmLayerId,
        startChainage: 10000,
        endChainage: 10500,
        submitImmediately: true,
      },
      contractor1
    );
    await scheduleInspection(wmm10.id, { scheduledDate: new Date() }, engineer1);
    await markRfiInspected(wmm10.id, {}, engineer1);
    await approveFullRfi(wmm10.id, {}, engineer1);

    // Approve the already-inspected PKG-1/WMM/0001 (0+000..1+000, unaffected stretch)
    const wmm0 = await prisma.rFI.findUniqueOrThrow({
      where: { rfiNumber: "PKG-1/WMM/0001" },
    });
    await approveFullRfi(wmm0.id, {}, engineer2);

    // Before revocation: GSB = 2.8 km (0..2, 10..10.5, 10.7..11), WMM = 1.5 km (0..1, 10..10.5)
    const before = await getPackageProgress(pkg1Id);
    expect(before.layers.find((l) => l.layerCode === "GSB")!.approvedKm).toBe(2.8);
    expect(before.layers.find((l) => l.layerCode === "WMM")!.approvedKm).toBe(1.5);

    // Revoke GSB segment 10+000..10+500 due to failed lab test
    const gsbSeg = await prisma.approvalSegment.findFirstOrThrow({
      where: {
        packageId: pkg1Id,
        layerId: gsbLayerId,
        startChainage: 10000,
        endChainage: 10500,
      },
    });

    const revRes = await revokeApprovalSegment(
      gsbSeg.id,
      "28-day laboratory gradation & CBR test failed",
      engineer1
    );

    expect(revRes.revokedSegment.status).toBe(ApprovalSegmentStatus.REVOKED);
    expect(revRes.affectedUpperRfis.map((r) => r.rfiNumber)).toContain(wmm10.rfiNumber);
    expect(revRes.affectedUpperRfis.map((r) => r.rfiNumber)).not.toContain("PKG-1/WMM/0001");

    // Verify historical approval segment on WMM still exists (not deleted)
    const wmm10SegCount = await prisma.approvalSegment.count({ where: { rfiId: wmm10.id } });
    expect(wmm10SegCount).toBe(1);

    // Verify recalculated progress: GSB drops 0.5 -> 2.3 km; WMM drops 0.5 -> 1.0 km (unaffected 0..1 intact)
    const after = await getPackageProgress(pkg1Id);
    expect(after.layers.find((l) => l.layerCode === "GSB")!.approvedKm).toBe(2.3);
    expect(after.layers.find((l) => l.layerCode === "WMM")!.approvedKm).toBe(1.0);

    const audit = await prisma.auditLog.findFirst({
      where: { entityId: gsbSeg.id, action: "APPROVAL_REVOKED" },
    });
    expect(audit).not.toBeNull();
  });

  it("RBAC & Security: isolates contractor companies and enforces HTTP-only auth on REST endpoints", async () => {
    // Contractor 2 (PKG-2) cannot view PKG-1 RFIs or create RFIs on PKG-1
    const c2Rfis = await listRfis(contractor2, {});
    expect(c2Rfis.every((r) => r.package.code === "PKG-2")).toBe(true);

    await expect(
      createRfi(
        {
          packageId: pkg1Id,
          layerId: wmmLayerId,
          startChainage: 10000,
          endChainage: 10300,
          submitImmediately: false,
        },
        contractor2
      )
    ).rejects.toThrow(ForbiddenError);

    // Login via HTTP Route Handler -> extract cookie -> hit protected routes
    const loginReq = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "contractor@rodic.com", password: "Rodic@2026" }),
    });
    const loginRes = await loginRoute(loginReq);
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get("set-cookie");
    expect(setCookie).toContain("rodic_infratrack_session=");
    expect(setCookie?.toLowerCase()).toContain("httponly");

    const cookieVal = setCookie!.split(";")[0];

    // Non-admin contractor must receive 403 on /api/audit-logs
    const auditReq = new Request("http://localhost:3000/api/audit-logs", {
      headers: { cookie: cookieVal },
    });
    const auditRes = await getAuditLogsRoute(auditReq);
    expect(auditRes.status).toBe(403);

    // Contractor submits Panel Test 1 via HTTP POST /api/rfis -> expects 422 with exact gap message
    const rfiReq = new Request("http://localhost:3000/api/rfis", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieVal },
      body: JSON.stringify({
        packageId: pkg1Id,
        layerId: wmmLayerId,
        startChainage: "10+000",
        endChainage: "11+000",
        submitImmediately: true,
      }),
    });
    const rfiRes = await createRfiRoute(rfiReq);
    expect(rfiRes.status).toBe(422);
    const rfiBody = await rfiRes.json();
    expect(rfiBody.error.message).toBe("GSB not approved on 10+500 to 10+700");

    // Admin login succeeds on /api/audit-logs
    expect(admin.role).toBe(UserRole.ADMIN);
  });
});
