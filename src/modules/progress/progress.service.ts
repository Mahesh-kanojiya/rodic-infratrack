import { ApprovalSegmentStatus, RFIStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import {
  AuthenticatedUser,
  assertPackageAccess,
  getAccessiblePackageIds,
} from "@/modules/auth/session";
import {
  ChainageInterval,
  calculateUnionLength,
  findUncoveredGaps,
  getIntervalIntersection,
  mergeIntervals,
  splitInterval,
  subtractIntervals,
} from "@/modules/chainage/chainage";
import { OPEN_RFI_STATUSES } from "@/modules/rfi/state-machine";

export interface LayerProgressMetrics {
  layerId: string;
  layerCode: string;
  layerName: string;
  orderIndex: number;
  totalPackageKm: number;
  approvedKm: number;
  remainingKm: number;
  percentageCompleted: number;
  pendingInspectionKm: number;
  rejectedKm: number;
  atRiskKm: number;
  revokedKm: number;
}

export interface PackageProgressSummary {
  packageId: string;
  packageCode: string;
  packageName: string;
  startChainage: number;
  endChainage: number;
  totalPackageKm: number;
  overallPercentage: number;
  layers: LayerProgressMetrics[];
}

function roundKm(metres: number): number {
  return Number((metres / 1000).toFixed(3));
}

/**
 * Intersects two sets of intervals so only segments covered by BOTH sets remain.
 */
function intersectIntervalSets(
  setA: ChainageInterval[],
  setB: ChainageInterval[]
): ChainageInterval[] {
  const mergedA = mergeIntervals(setA);
  const mergedB = mergeIntervals(setB);
  const out: ChainageInterval[] = [];
  for (const a of mergedA) {
    for (const b of mergedB) {
      const inter = getIntervalIntersection(a, b);
      if (inter) out.push(inter);
    }
  }
  return mergeIntervals(out);
}

/**
 * Calculates real-time, DB-driven progress for a single package across all active construction layers.
 * Strictly counts only ACTIVE approved segments whose underlying lower-layer chainage is also currently valid
 * (so Variant B revocations immediately invalidate affected upper-layer progress while keeping unaffected stretches intact).
 */
function computePackageProgressSummary(params: {
  pkg: { id: string; code: string; name: string; startChainage: number; endChainage: number };
  layers: Array<{ id: string; code: string; name: string; orderIndex: number }>;
  approvalSegments: Array<{
    layerId: string;
    startChainage: number;
    endChainage: number;
    status: ApprovalSegmentStatus;
    rfi: { isAtRisk: boolean };
  }>;
  rejectionSegments: Array<{
    layerId: string;
    startChainage: number;
    endChainage: number;
  }>;
  rfis: Array<{
    id: string;
    layerId: string;
    status: RFIStatus;
    isAtRisk: boolean;
    startChainage: number;
    endChainage: number;
  }>;
}): PackageProgressSummary {
  const { pkg, layers, approvalSegments, rejectionSegments, rfis } = params;
  const totalMetres = Math.max(0, pkg.endChainage - pkg.startChainage);
  const totalPackageKm = roundKm(totalMetres);

  let prevValidCoverage: ChainageInterval[] | null = null;
  const layerMetrics: LayerProgressMetrics[] = [];

  for (const layer of layers) {
    const layerApprovals = approvalSegments.filter((s) => s.layerId === layer.id);
    const activeNonAtRisk = layerApprovals
      .filter(
        (s) => s.status === ApprovalSegmentStatus.ACTIVE && !s.rfi.isAtRisk
      )
      .map((s) => ({ start: s.startChainage, end: s.endChainage }));

    const validApprovedIntervals: ChainageInterval[] =
      prevValidCoverage === null
        ? mergeIntervals(activeNonAtRisk)
        : intersectIntervalSets(activeNonAtRisk, prevValidCoverage);

    const allActiveIntervals = mergeIntervals(
      layerApprovals
        .filter((s) => s.status === ApprovalSegmentStatus.ACTIVE)
        .map((s) => ({ start: s.startChainage, end: s.endChainage }))
    );

    const revokedIntervals = mergeIntervals(
      layerApprovals
        .filter((s) => s.status === ApprovalSegmentStatus.REVOKED)
        .map((s) => ({ start: s.startChainage, end: s.endChainage }))
    );

    const openIntervals = mergeIntervals(
      rfis
        .filter(
          (r) =>
            r.layerId === layer.id &&
            OPEN_RFI_STATUSES.includes(r.status) &&
            !r.isAtRisk
        )
        .map((r) => ({ start: r.startChainage, end: r.endChainage }))
    );

    const atRiskRfiIntervals = mergeIntervals(
      rfis
        .filter((r) => r.layerId === layer.id && r.isAtRisk)
        .map((r) => ({ start: r.startChainage, end: r.endChainage }))
    );

    const lostSupportIntervals = allActiveIntervals.flatMap((iv) =>
      findUncoveredGaps(iv, validApprovedIntervals)
    );
    const atRiskIntervals = mergeIntervals([
      ...atRiskRfiIntervals,
      ...lostSupportIntervals,
    ]);

    const rawRejected = rejectionSegments
      .filter((r) => r.layerId === layer.id)
      .map((r) => ({ start: r.startChainage, end: r.endChainage }));
    const activeRejected = mergeIntervals(rawRejected).flatMap((r) =>
      subtractIntervals(r, validApprovedIntervals)
    );

    const approvedMetres = calculateUnionLength(validApprovedIntervals);
    const remainingMetres = Math.max(0, totalMetres - approvedMetres);
    const pendingMetres = calculateUnionLength(openIntervals);
    const rejectedMetres = calculateUnionLength(activeRejected);
    const atRiskMetres = calculateUnionLength(atRiskIntervals);
    const revokedMetres = calculateUnionLength(revokedIntervals);

    const percentageCompleted =
      totalMetres > 0 ? Number(((approvedMetres / totalMetres) * 100).toFixed(2)) : 0;

    layerMetrics.push({
      layerId: layer.id,
      layerCode: layer.code,
      layerName: layer.name,
      orderIndex: layer.orderIndex,
      totalPackageKm,
      approvedKm: roundKm(approvedMetres),
      remainingKm: roundKm(remainingMetres),
      percentageCompleted,
      pendingInspectionKm: roundKm(pendingMetres),
      rejectedKm: roundKm(rejectedMetres),
      atRiskKm: roundKm(atRiskMetres),
      revokedKm: roundKm(revokedMetres),
    });

    prevValidCoverage = validApprovedIntervals;
  }

  const overallPercentage =
    layerMetrics.length > 0
      ? Number(
          (
            layerMetrics.reduce((sum, l) => sum + l.percentageCompleted, 0) /
            layerMetrics.length
          ).toFixed(2)
        )
      : 0;

  return {
    packageId: pkg.id,
    packageCode: pkg.code,
    packageName: pkg.name,
    startChainage: pkg.startChainage,
    endChainage: pkg.endChainage,
    totalPackageKm,
    overallPercentage,
    layers: layerMetrics,
  };
}

export async function getPackageProgress(
  packageId: string,
  actor?: AuthenticatedUser
): Promise<PackageProgressSummary> {
  if (actor) {
    await assertPackageAccess(actor, packageId);
  }

  const [pkg, layers, approvalSegments, rejectionSegments, rfis] = await Promise.all([
    prisma.package.findUnique({ where: { id: packageId } }),
    prisma.constructionLayer.findMany({
      where: { isActive: true },
      orderBy: { orderIndex: "asc" },
    }),
    prisma.approvalSegment.findMany({
      where: { packageId },
      include: { rfi: { select: { isAtRisk: true } } },
    }),
    prisma.rejectionSegment.findMany({ where: { packageId } }),
    prisma.rFI.findMany({
      where: { packageId },
      select: {
        id: true,
        layerId: true,
        status: true,
        isAtRisk: true,
        startChainage: true,
        endChainage: true,
      },
    }),
  ]);

  if (!pkg) throw new NotFoundError("Road package not found.");

  return computePackageProgressSummary({
    pkg,
    layers,
    approvalSegments,
    rejectionSegments,
    rfis,
  });
}

export async function getAllAccessiblePackagesProgress(
  actor: AuthenticatedUser,
  precomputedAccessibleIds?: string[] | null
): Promise<PackageProgressSummary[]> {
  const accessibleIds =
    precomputedAccessibleIds !== undefined
      ? precomputedAccessibleIds
      : await getAccessiblePackageIds(actor);

  const pkgFilter =
    accessibleIds !== null ? { in: accessibleIds } : undefined;

  const [packages, layers, approvalSegments, rejectionSegments, rfis] =
    await Promise.all([
      prisma.package.findMany({
        where: {
          isActive: true,
          ...(pkgFilter ? { id: pkgFilter } : {}),
        },
        orderBy: { code: "asc" },
      }),
      prisma.constructionLayer.findMany({
        where: { isActive: true },
        orderBy: { orderIndex: "asc" },
      }),
      prisma.approvalSegment.findMany({
        where: pkgFilter ? { packageId: pkgFilter } : {},
        include: { rfi: { select: { isAtRisk: true } } },
      }),
      prisma.rejectionSegment.findMany({
        where: pkgFilter ? { packageId: pkgFilter } : {},
      }),
      prisma.rFI.findMany({
        where: pkgFilter ? { packageId: pkgFilter } : {},
        select: {
          id: true,
          packageId: true,
          layerId: true,
          status: true,
          isAtRisk: true,
          startChainage: true,
          endChainage: true,
        },
      }),
    ]);

  return packages.map((pkg) =>
    computePackageProgressSummary({
      pkg,
      layers,
      approvalSegments: approvalSegments.filter((s) => s.packageId === pkg.id),
      rejectionSegments: rejectionSegments.filter((r) => r.packageId === pkg.id),
      rfis: rfis.filter((r) => r.packageId === pkg.id),
    })
  );
}

export type StripSegmentStatus =
  | "APPROVED"
  | "UNDER_INSPECTION"
  | "REJECTED"
  | "AT_RISK"
  | "NOT_STARTED";

export interface StripSegmentDetail {
  id: string;
  packageId: string;
  packageCode: string;
  layerId: string;
  layerCode: string;
  layerName: string;
  startChainage: number;
  endChainage: number;
  status: StripSegmentStatus;
  relatedRfis: Array<{
    id: string;
    rfiNumber: string;
    status: RFIStatus;
    isAtRisk: boolean;
    atRiskReason: string | null;
    contractor: string;
    engineer: string | null;
    submittedAt: Date | null;
    inspectedAt: Date | null;
    decidedAt: Date | null;
    rejectionReason: string | null;
  }>;
  approvalDetails: Array<{
    id: string;
    status: ApprovalSegmentStatus;
    approvedBy: string;
    approvedAt: Date;
    revokedBy: string | null;
    revokedAt: Date | null;
    revocationReason: string | null;
  }>;
  rejectionDetails: Array<{
    id: string;
    reason: string;
    rejectedBy: string;
    rejectedAt: Date;
  }>;
}

export interface StripViewLayerRow {
  layerId: string;
  layerCode: string;
  layerName: string;
  orderIndex: number;
  segments: StripSegmentDetail[];
}

export interface ChainageStripViewResponse {
  package: {
    id: string;
    code: string;
    name: string;
    startChainage: number;
    endChainage: number;
  };
  layers: StripViewLayerRow[];
}

/**
 * Generates exact database-derived, partitioned chainage strip segments
 * for every construction layer in a road package.
 */
export async function getChainageStripView(
  packageId: string,
  actor?: AuthenticatedUser
): Promise<ChainageStripViewResponse> {
  if (actor) {
    await assertPackageAccess(actor, packageId);
  }

  const [pkg, layers, rfis, approvals, rejections] = await Promise.all([
    prisma.package.findUnique({ where: { id: packageId } }),
    prisma.constructionLayer.findMany({
      where: { isActive: true },
      orderBy: { orderIndex: "asc" },
    }),
    prisma.rFI.findMany({
      where: { packageId },
      include: {
        company: { select: { name: true } },
        assignedEngineer: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.approvalSegment.findMany({
      where: { packageId },
      include: {
        approvedBy: { select: { name: true } },
        revokedBy: { select: { name: true } },
      },
    }),
    prisma.rejectionSegment.findMany({
      where: { packageId },
      include: {
        rejectedBy: { select: { name: true } },
      },
    }),
  ]);

  if (!pkg) throw new NotFoundError("Road package not found.");

  const pkgRange: ChainageInterval = {
    start: pkg.startChainage,
    end: pkg.endChainage,
  };

  let prevValidCoverage: ChainageInterval[] | null = null;
  const rows: StripViewLayerRow[] = [];

  for (const layer of layers) {
    const layerRfis = rfis.filter((r) => r.layerId === layer.id);
    const layerApprovals = approvals.filter((a) => a.layerId === layer.id);
    const layerRejections = rejections.filter((r) => r.layerId === layer.id);

    const activeNonAtRisk = layerApprovals
      .filter((a) => {
        const parentRfi = layerRfis.find((r) => r.id === a.rfiId);
        return a.status === ApprovalSegmentStatus.ACTIVE && !parentRfi?.isAtRisk;
      })
      .map((a) => ({ start: a.startChainage, end: a.endChainage }));

    const validApproved: ChainageInterval[] =
      prevValidCoverage === null
        ? mergeIntervals(activeNonAtRisk)
        : intersectIntervalSets(activeNonAtRisk, prevValidCoverage);

    // Collect all boundary split points across approvals, rejections, and RFIs
    const splitPoints: number[] = [];
    for (const a of layerApprovals) {
      splitPoints.push(a.startChainage, a.endChainage);
    }
    for (const r of layerRejections) {
      splitPoints.push(r.startChainage, r.endChainage);
    }
    for (const rfi of layerRfis) {
      splitPoints.push(rfi.startChainage, rfi.endChainage);
    }
    for (const v of validApproved) {
      splitPoints.push(v.start, v.end);
    }

    const atomicIntervals = splitInterval(pkgRange, splitPoints);
    const segments: StripSegmentDetail[] = [];

    for (let idx = 0; idx < atomicIntervals.length; idx++) {
      const iv = atomicIntervals[idx];
      const overlaps = (s: { startChainage: number; endChainage: number }) =>
        Math.max(iv.start, s.startChainage) < Math.min(iv.end, s.endChainage);

      const matchingRfis = layerRfis.filter(overlaps);
      const matchingApprovals = layerApprovals.filter(overlaps);
      const matchingRejections = layerRejections.filter(overlaps);

      const isValidApproved = validApproved.some(
        (v) => Math.max(iv.start, v.start) < Math.min(iv.end, v.end)
      );
      const hasAtRiskRfi = matchingRfis.some((r) => r.isAtRisk);
      const hasRevokedApproval = matchingApprovals.some(
        (a) => a.status === ApprovalSegmentStatus.REVOKED
      );
      const hasActiveApprovalLostSupport =
        matchingApprovals.some((a) => a.status === ApprovalSegmentStatus.ACTIVE) &&
        !isValidApproved;
      const hasOpenRfi = matchingRfis.some((r) =>
        OPEN_RFI_STATUSES.includes(r.status)
      );

      let status: StripSegmentStatus = "NOT_STARTED";
      if (hasAtRiskRfi || hasActiveApprovalLostSupport) {
        status = "AT_RISK";
      } else if (isValidApproved) {
        status = "APPROVED";
      } else if (hasOpenRfi) {
        status = "UNDER_INSPECTION";
      } else if (matchingRejections.length > 0 || hasRevokedApproval) {
        status = "REJECTED";
      }

      const detail: StripSegmentDetail = {
        id: `${layer.code}-${iv.start}-${iv.end}`,
        packageId: pkg.id,
        packageCode: pkg.code,
        layerId: layer.id,
        layerCode: layer.code,
        layerName: layer.name,
        startChainage: iv.start,
        endChainage: iv.end,
        status,
        relatedRfis: matchingRfis.map((r) => ({
          id: r.id,
          rfiNumber: r.rfiNumber,
          status: r.status,
          isAtRisk: r.isAtRisk,
          atRiskReason: r.atRiskReason,
          contractor: r.company.name,
          engineer: r.assignedEngineer?.name ?? null,
          submittedAt: r.submittedAt,
          inspectedAt: r.inspectedAt,
          decidedAt: r.decidedAt,
          rejectionReason: r.rejectionReason,
        })),
        approvalDetails: matchingApprovals.map((a) => ({
          id: a.id,
          status: a.status,
          approvedBy: a.approvedBy.name,
          approvedAt: a.approvedAt,
          revokedBy: a.revokedBy?.name ?? null,
          revokedAt: a.revokedAt,
          revocationReason: a.revocationReason,
        })),
        rejectionDetails: matchingRejections.map((r) => ({
          id: r.id,
          reason: r.reason,
          rejectedBy: r.rejectedBy.name,
          rejectedAt: r.rejectedAt,
        })),
      };

      // Coalesce adjacent NOT_STARTED segments with identical empty metadata
      const prev = segments[segments.length - 1];
      if (
        prev &&
        prev.status === "NOT_STARTED" &&
        detail.status === "NOT_STARTED" &&
        prev.relatedRfis.length === 0 &&
        detail.relatedRfis.length === 0
      ) {
        prev.endChainage = detail.endChainage;
        prev.id = `${layer.code}-${prev.startChainage}-${prev.endChainage}`;
      } else {
        segments.push(detail);
      }
    }

    rows.push({
      layerId: layer.id,
      layerCode: layer.code,
      layerName: layer.name,
      orderIndex: layer.orderIndex,
      segments,
    });

    prevValidCoverage = validApproved;
  }

  return {
    package: {
      id: pkg.id,
      code: pkg.code,
      name: pkg.name,
      startChainage: pkg.startChainage,
      endChainage: pkg.endChainage,
    },
    layers: rows,
  };
}
