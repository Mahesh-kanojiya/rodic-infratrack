import { ApprovalSegmentStatus, RFIStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AuthenticatedUser, getAccessiblePackageIds } from "@/modules/auth/session";
import {
  ChainageInterval,
  findUncoveredGaps,
  formatChainageRange,
  getIntervalIntersection,
} from "@/modules/chainage/chainage";

export interface StuckNextLayerStretch {
  id: string;
  packageId: string;
  packageCode: string;
  packageName: string;
  approvedLayerId: string;
  approvedLayerName: string;
  nextLayerId: string;
  nextLayerName: string;
  startChainage: number;
  endChainage: number;
  chainageRange: string;
  lengthKm: number;
  relatedRfiId: string;
  relatedRfiNumber: string;
  approvedAt: Date;
  waitingDays: number;
  waitingHours: number;
  responsibleEngineer: string | null;
  delayStatus: "STUCK_OVER_30_DAYS";
}

export interface DelayedInspectionRfi {
  id: string;
  rfiId: string;
  rfiNumber: string;
  packageId: string;
  packageCode: string;
  packageName: string;
  layerId: string;
  layerName: string;
  startChainage: number;
  endChainage: number;
  chainageRange: string;
  status: RFIStatus;
  submittedAt: Date;
  scheduledAt: Date | null;
  waitingHours: number;
  waitingDays: number;
  responsibleEngineer: string | null;
  contractorName: string;
  delayStatus: "INSPECTION_OVERDUE_48H";
}

export interface StuckStretchesReport {
  stuckNextLayerStretches: StuckNextLayerStretch[];
  delayedInspectionRfis: DelayedInspectionRfi[];
  summary: {
    stuckStretchCount: number;
    stuckStretchTotalKm: number;
    delayedRfiCount: number;
  };
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

/**
 * Pure detector for stretches where a lower layer was approved > 30 days ago
 * and the immediately next layer has not started work on that stretch.
 */
export function detectStuckNextLayerStretches(params: {
  now?: Date;
  layers: Array<{ id: string; name: string; orderIndex: number }>;
  packages: Array<{ id: string; code: string; name: string }>;
  approvalSegments: Array<{
    id: string;
    packageId: string;
    layerId: string;
    rfiId: string;
    rfiNumber: string;
    startChainage: number;
    endChainage: number;
    status: ApprovalSegmentStatus;
    approvedAt: Date;
    assignedEngineerName: string | null;
  }>;
  rfis: Array<{
    id: string;
    packageId: string;
    layerId: string;
    status: RFIStatus;
    startChainage: number;
    endChainage: number;
  }>;
}): StuckNextLayerStretch[] {
  const now = params.now ?? new Date();
  const orderedLayers = [...params.layers].sort((a, b) => a.orderIndex - b.orderIndex);
  const pkgMap = new Map(params.packages.map((p) => [p.id, p]));
  const results: StuckNextLayerStretch[] = [];

  for (const pkg of params.packages) {
    for (let i = 0; i < orderedLayers.length - 1; i++) {
      const lowerLayer = orderedLayers[i];
      const nextLayer = orderedLayers[i + 1];

      // Consider upper layer "started" on any stretch covered by non-draft RFIs (submitted, scheduled, inspected, approved, partly_approved, rejected)
      const nextLayerStartedIntervals: ChainageInterval[] = params.rfis
        .filter(
          (r) =>
            r.packageId === pkg.id &&
            r.layerId === nextLayer.id &&
            r.status !== RFIStatus.DRAFT
        )
        .map((r) => ({ start: r.startChainage, end: r.endChainage }));

      const eligibleLowerApprovals = params.approvalSegments.filter((seg) => {
        if (
          seg.packageId !== pkg.id ||
          seg.layerId !== lowerLayer.id ||
          seg.status !== ApprovalSegmentStatus.ACTIVE
        ) {
          return false;
        }
        return now.getTime() - seg.approvedAt.getTime() > THIRTY_DAYS_MS;
      });

      for (const seg of eligibleLowerApprovals) {
        const gaps = findUncoveredGaps(
          { start: seg.startChainage, end: seg.endChainage },
          nextLayerStartedIntervals
        );

        for (const gap of gaps) {
          const inter = getIntervalIntersection(
            { start: seg.startChainage, end: seg.endChainage },
            gap
          );
          if (!inter) continue;

          const waitMs = now.getTime() - seg.approvedAt.getTime();
          const waitingHours = Math.floor(waitMs / (1000 * 60 * 60));
          const waitingDays = Math.floor(waitMs / (1000 * 60 * 60 * 24));
          const pkgInfo = pkgMap.get(pkg.id)!;

          results.push({
            id: `${seg.id}-${inter.start}-${inter.end}`,
            packageId: pkg.id,
            packageCode: pkgInfo.code,
            packageName: pkgInfo.name,
            approvedLayerId: lowerLayer.id,
            approvedLayerName: lowerLayer.name,
            nextLayerId: nextLayer.id,
            nextLayerName: nextLayer.name,
            startChainage: inter.start,
            endChainage: inter.end,
            chainageRange: formatChainageRange(inter.start, inter.end),
            lengthKm: Number(((inter.end - inter.start) / 1000).toFixed(3)),
            relatedRfiId: seg.rfiId,
            relatedRfiNumber: seg.rfiNumber,
            approvedAt: seg.approvedAt,
            waitingDays,
            waitingHours,
            responsibleEngineer: seg.assignedEngineerName,
            delayStatus: "STUCK_OVER_30_DAYS",
          });
        }
      }
    }
  }

  return results.sort((a, b) => b.waitingDays - a.waitingDays);
}

/**
 * Pure detector for RFIs waiting > 48 hours for inspection (SUBMITTED or SCHEDULED).
 */
export function detectDelayedInspectionRfis(params: {
  now?: Date;
  rfis: Array<{
    id: string;
    rfiNumber: string;
    packageId: string;
    packageCode: string;
    packageName: string;
    layerId: string;
    layerName: string;
    startChainage: number;
    endChainage: number;
    status: RFIStatus;
    submittedAt: Date | null;
    scheduledAt: Date | null;
    responsibleEngineer: string | null;
    contractorName: string;
  }>;
}): DelayedInspectionRfi[] {
  const now = params.now ?? new Date();
  const delayed: DelayedInspectionRfi[] = [];

  for (const rfi of params.rfis) {
    if (
      rfi.status !== RFIStatus.SUBMITTED &&
      rfi.status !== RFIStatus.SCHEDULED
    ) {
      continue;
    }
    if (!rfi.submittedAt) continue;

    const waitMs = now.getTime() - rfi.submittedAt.getTime();
    if (waitMs > FORTY_EIGHT_HOURS_MS) {
      const waitingHours = Math.floor(waitMs / (1000 * 60 * 60));
      const waitingDays = Math.floor(waitMs / (1000 * 60 * 60 * 24));
      delayed.push({
        id: rfi.id,
        rfiId: rfi.id,
        rfiNumber: rfi.rfiNumber,
        packageId: rfi.packageId,
        packageCode: rfi.packageCode,
        packageName: rfi.packageName,
        layerId: rfi.layerId,
        layerName: rfi.layerName,
        startChainage: rfi.startChainage,
        endChainage: rfi.endChainage,
        chainageRange: formatChainageRange(rfi.startChainage, rfi.endChainage),
        status: rfi.status,
        submittedAt: rfi.submittedAt,
        scheduledAt: rfi.scheduledAt,
        waitingHours,
        waitingDays,
        responsibleEngineer: rfi.responsibleEngineer,
        contractorName: rfi.contractorName,
        delayStatus: "INSPECTION_OVERDUE_48H",
      });
    }
  }

  return delayed.sort((a, b) => b.waitingHours - a.waitingHours);
}

/**
 * Fetches live database records and computes both stuck-stretch and overdue-inspection alerts.
 */
export async function getStuckStretchesReport(
  actor: AuthenticatedUser,
  packageIdFilter?: string,
  precomputedAccessibleIds?: string[] | null
): Promise<StuckStretchesReport> {
  const accessibleIds =
    precomputedAccessibleIds !== undefined
      ? precomputedAccessibleIds
      : await getAccessiblePackageIds(actor);
  const pkgWhere = {
    isActive: true,
    ...(accessibleIds !== null ? { id: { in: accessibleIds } } : {}),
    ...(packageIdFilter ? { id: packageIdFilter } : {}),
  };

  const packages = await prisma.package.findMany({
    where: pkgWhere,
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });

  const packageIds = packages.map((p) => p.id);
  if (packageIds.length === 0) {
    return {
      stuckNextLayerStretches: [],
      delayedInspectionRfis: [],
      summary: {
        stuckStretchCount: 0,
        stuckStretchTotalKm: 0,
        delayedRfiCount: 0,
      },
    };
  }

  const [layers, approvalSegments, rfis] = await Promise.all([
    prisma.constructionLayer.findMany({
      where: { isActive: true },
      orderBy: { orderIndex: "asc" },
      select: { id: true, name: true, orderIndex: true },
    }),
    prisma.approvalSegment.findMany({
      where: {
        packageId: { in: packageIds },
        status: ApprovalSegmentStatus.ACTIVE,
      },
      include: {
        rfi: {
          select: {
            rfiNumber: true,
            assignedEngineer: { select: { name: true } },
          },
        },
        approvedBy: { select: { name: true } },
      },
    }),
    prisma.rFI.findMany({
      where: {
        packageId: { in: packageIds },
        ...(actor.role === "CONTRACTOR"
          ? { companyId: actor.companyId ?? "__NONE__" }
          : {}),
      },
      include: {
        package: { select: { code: true, name: true } },
        layer: { select: { name: true } },
        company: { select: { name: true } },
        assignedEngineer: { select: { name: true } },
      },
    }),
  ]);

  const now = new Date();
  const stuckNextLayerStretches = detectStuckNextLayerStretches({
    now,
    layers,
    packages,
    approvalSegments: approvalSegments.map((s) => ({
      id: s.id,
      packageId: s.packageId,
      layerId: s.layerId,
      rfiId: s.rfiId,
      rfiNumber: s.rfi.rfiNumber,
      startChainage: s.startChainage,
      endChainage: s.endChainage,
      status: s.status,
      approvedAt: s.approvedAt,
      assignedEngineerName: s.rfi.assignedEngineer?.name ?? s.approvedBy.name,
    })),
    rfis: rfis.map((r) => ({
      id: r.id,
      packageId: r.packageId,
      layerId: r.layerId,
      status: r.status,
      startChainage: r.startChainage,
      endChainage: r.endChainage,
    })),
  });

  const delayedInspectionRfis = detectDelayedInspectionRfis({
    now,
    rfis: rfis.map((r) => ({
      id: r.id,
      rfiNumber: r.rfiNumber,
      packageId: r.packageId,
      packageCode: r.package.code,
      packageName: r.package.name,
      layerId: r.layerId,
      layerName: r.layer.name,
      startChainage: r.startChainage,
      endChainage: r.endChainage,
      status: r.status,
      submittedAt: r.submittedAt,
      scheduledAt: r.scheduledAt,
      responsibleEngineer: r.assignedEngineer?.name ?? null,
      contractorName: r.company.name,
    })),
  });

  const stuckStretchTotalKm = Number(
    stuckNextLayerStretches
      .reduce((sum, s) => sum + s.lengthKm, 0)
      .toFixed(3)
  );

  return {
    stuckNextLayerStretches,
    delayedInspectionRfis,
    summary: {
      stuckStretchCount: stuckNextLayerStretches.length,
      stuckStretchTotalKm,
      delayedRfiCount: delayedInspectionRfis.length,
    },
  };
}
