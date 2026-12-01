import { ApprovalSegmentStatus, RFIStatus } from "@prisma/client";
import { prisma, PrismaTx } from "@/lib/db";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  ChainageInterval,
  findOverlappingIntervals,
  findUncoveredGaps,
  formatChainageRange,
  validateChainageRange,
} from "@/modules/chainage/chainage";
import { OPEN_RFI_STATUSES } from "@/modules/rfi/state-machine";

export interface LayerValidationInput {
  packageId: string;
  layerId: string;
  startChainage: number;
  endChainage: number;
  excludeRfiId?: string;
}

/**
 * Enforces:
 * 1. Package chainage bounds (start >= pkg.startChainage, end <= pkg.endChainage)
 * 2. No overlap with existing OPEN RFIs (SUBMITTED, SCHEDULED, INSPECTED) on same package + layer
 * 3. No overlap with existing ACTIVE approved segments on same package + layer
 * 4. Continuous coverage of immediately preceding layer's ACTIVE approved segments across the entire range
 */
export async function validateLayerDependencyAndOverlap(
  input: LayerValidationInput,
  tx?: PrismaTx
): Promise<void> {
  const db = tx ?? prisma;

  const [pkg, layer, openRfis, activeApprovedSameLayer, orderedLayers] =
    await Promise.all([
      db.package.findUnique({ where: { id: input.packageId } }),
      db.constructionLayer.findUnique({ where: { id: input.layerId } }),
      db.rFI.findMany({
        where: {
          packageId: input.packageId,
          layerId: input.layerId,
          status: { in: OPEN_RFI_STATUSES },
          ...(input.excludeRfiId ? { id: { not: input.excludeRfiId } } : {}),
        },
        select: {
          id: true,
          rfiNumber: true,
          status: true,
          startChainage: true,
          endChainage: true,
        },
      }),
      db.approvalSegment.findMany({
        where: {
          packageId: input.packageId,
          layerId: input.layerId,
          status: ApprovalSegmentStatus.ACTIVE,
          ...(input.excludeRfiId ? { rfiId: { not: input.excludeRfiId } } : {}),
        },
        select: {
          id: true,
          startChainage: true,
          endChainage: true,
          rfi: { select: { rfiNumber: true } },
        },
      }),
      db.constructionLayer.findMany({
        where: { isActive: true },
        orderBy: { orderIndex: "asc" },
      }),
    ]);

  if (!pkg) throw new NotFoundError("Road package not found.");
  if (!layer || !layer.isActive) {
    throw new NotFoundError("Construction layer not found or inactive.");
  }

  const targetInterval = validateChainageRange(
    input.startChainage,
    input.endChainage,
    { min: pkg.startChainage, max: pkg.endChainage }
  );

  // 1. Prevent overlapping open RFIs on the same package & layer
  const overlappingOpen = findOverlappingIntervals(
    targetInterval,
    openRfis.map((r) => ({
      ...r,
      start: r.startChainage,
      end: r.endChainage,
    }))
  );

  if (overlappingOpen.length > 0) {
    const first = overlappingOpen[0];
    throw new ConflictError(
      `Chainage ${formatChainageRange(targetInterval.start, targetInterval.end)} overlaps with open RFI ${first.rfiNumber} (${first.status}) covering ${formatChainageRange(first.startChainage, first.endChainage)}.`
    );
  }

  // 2. Prevent overlapping ACTIVE approved segments on the same package & layer
  const overlappingApproved = findOverlappingIntervals(
    targetInterval,
    activeApprovedSameLayer.map((s) => ({
      ...s,
      start: s.startChainage,
      end: s.endChainage,
    }))
  );

  if (overlappingApproved.length > 0) {
    const first = overlappingApproved[0];
    throw new ConflictError(
      `${layer.name} already has approved coverage on ${formatChainageRange(first.startChainage, first.endChainage)} (RFI ${first.rfi.rfiNumber}). Overlapping submission is not allowed.`
    );
  }

  // 3. Enforce immediately preceding layer continuous approved coverage

  const currentIdx = orderedLayers.findIndex((l) => l.id === layer.id);
  if (currentIdx > 0) {
    const previousLayer = orderedLayers[currentIdx - 1];
    const prevApprovedSegments = await db.approvalSegment.findMany({
      where: {
        packageId: input.packageId,
        layerId: previousLayer.id,
        status: ApprovalSegmentStatus.ACTIVE,
      },
      select: { startChainage: true, endChainage: true },
    });

    const coveredIntervals: ChainageInterval[] = prevApprovedSegments.map((s) => ({
      start: s.startChainage,
      end: s.endChainage,
    }));

    const gaps = findUncoveredGaps(targetInterval, coveredIntervals);
    if (gaps.length > 0) {
      const gapText = gaps
        .map((g) => formatChainageRange(g.start, g.end))
        .join(", ");
      throw new ValidationError(
        `${previousLayer.name} not approved on ${gapText}`,
        {
          requiredLayer: previousLayer.name,
          missingGaps: gaps.map((g) => ({
            start: g.start,
            end: g.end,
            formatted: formatChainageRange(g.start, g.end),
          })),
        }
      );
    }
  }
}

/**
 * Utility for checking whether an RFI's draft range is valid inside package bounds
 * without requiring lower-layer completion yet (used when saving DRAFT).
 */
export async function validateDraftChainageBounds(
  packageId: string,
  startChainage: number,
  endChainage: number,
  tx?: PrismaTx
): Promise<ChainageInterval> {
  const db = tx ?? prisma;
  const pkg = await db.package.findUnique({ where: { id: packageId } });
  if (!pkg) throw new NotFoundError("Road package not found.");

  return validateChainageRange(startChainage, endChainage, {
    min: pkg.startChainage,
    max: pkg.endChainage,
  });
}

/**
 * Finds all active upper-layer RFIs (or RFIs with active approvals) that intersect
 * a revoked chainage interval on a lower layer.
 */
export async function findIntersectingUpperLayerRfis(
  packageId: string,
  revokedLayerOrderIndex: number,
  revokedInterval: ChainageInterval,
  tx?: PrismaTx
) {
  const db = tx ?? prisma;

  const upperLayers = await db.constructionLayer.findMany({
    where: {
      isActive: true,
      orderIndex: { gt: revokedLayerOrderIndex },
    },
    select: { id: true, name: true, orderIndex: true },
  });

  if (upperLayers.length === 0) return [];
  const upperLayerIds = upperLayers.map((l) => l.id);

  // Find RFIs on upper layers that overlap the revoked interval and are either open or have approved/partly-approved work
  const candidateRfis = await db.rFI.findMany({
    where: {
      packageId,
      layerId: { in: upperLayerIds },
      status: {
        in: [
          RFIStatus.SUBMITTED,
          RFIStatus.SCHEDULED,
          RFIStatus.INSPECTED,
          RFIStatus.APPROVED,
          RFIStatus.PARTLY_APPROVED,
        ],
      },
      // Overlap condition in DB: start < revoked.end AND end > revoked.start
      startChainage: { lt: revokedInterval.end },
      endChainage: { gt: revokedInterval.start },
    },
    include: {
      layer: true,
      approvalSegments: {
        where: { status: ApprovalSegmentStatus.ACTIVE },
      },
    },
  });

  return candidateRfis;
}
