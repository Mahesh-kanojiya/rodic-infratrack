import {
  ApprovalSegmentStatus,
  InspectionOutcome,
  NotificationType,
  RFIStatus,
  UserRole,
} from "@prisma/client";
import { prisma, PrismaTx } from "@/lib/db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { AuthenticatedUser, assertPackageAccess } from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";
import {
  ChainageInterval,
  formatChainageRange,
  validatePartialApprovalRanges,
} from "@/modules/chainage/chainage";
import {
  findIntersectingUpperLayerRfis,
  validateLayerDependencyAndOverlap,
} from "@/modules/layers/layer-dependency.service";
import { notifyPackageUsers } from "@/modules/notifications/notifications.service";
import { assertValidRFITransition } from "@/modules/rfi/state-machine";

interface LockedRfiRow {
  id: string;
  rfiNumber: string;
  status: RFIStatus;
  version: number;
  packageId: string;
  layerId: string;
  companyId: string;
  rootRfiId: string | null;
  sequenceNumber: number;
  startChainage: number;
  endChainage: number;
  workLocation: string | null;
}

/**
 * Acquires a PostgreSQL row-level exclusive lock (FOR UPDATE) on the RFI
 * inside the active transaction and checks optimistic version & current status.
 */
async function lockAndVerifyRfi(
  tx: PrismaTx,
  rfiId: string,
  expectedVersion?: number
): Promise<LockedRfiRow> {
  const rows = await tx.$queryRaw<LockedRfiRow[]>`
    SELECT
      id,
      "rfiNumber",
      status,
      version,
      "packageId",
      "layerId",
      "companyId",
      "rootRfiId",
      "sequenceNumber",
      "startChainage",
      "endChainage",
      "workLocation"
    FROM "RFI"
    WHERE id = ${rfiId}
    FOR UPDATE
  `;

  const locked = rows[0];
  if (!locked) {
    throw new NotFoundError("RFI not found.");
  }

  if (expectedVersion !== undefined && locked.version !== expectedVersion) {
    throw new ConflictError(
      "Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status."
    );
  }

  return locked;
}

export async function scheduleInspection(
  rfiId: string,
  input: { scheduledDate: Date; notes?: string; expectedVersion?: number },
  actor: AuthenticatedUser
) {
  return prisma.$transaction(async (tx) => {
    const locked = await lockAndVerifyRfi(tx, rfiId, input.expectedVersion);
    await assertPackageAccess(actor, locked.packageId);

    let nextStatus: RFIStatus;
    try {
      nextStatus = assertValidRFITransition(locked.status, "SCHEDULE", actor.role);
    } catch (err) {
      if (locked.status !== RFIStatus.SUBMITTED && actor.role === UserRole.ENGINEER) {
        throw new ConflictError(
          "Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status."
        );
      }
      throw err;
    }

    const inspection = await tx.inspection.create({
      data: {
        rfiId,
        inspectorId: actor.id,
        scheduledDate: input.scheduledDate,
        notes: input.notes ?? null,
        outcome: InspectionOutcome.PENDING,
      },
    });

    const updated = await tx.rFI.update({
      where: { id: rfiId },
      data: {
        status: nextStatus,
        assignedEngineerId: actor.id,
        scheduledAt: input.scheduledDate,
        version: { increment: 1 },
      },
      include: { package: true, layer: true, company: true },
    });

    await tx.rFIStatusHistory.create({
      data: {
        rfiId,
        fromStatus: locked.status,
        toStatus: nextStatus,
        changedById: actor.id,
        comment: `Inspection scheduled for ${input.scheduledDate.toISOString()}`,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: rfiId,
        action: "RFI_SCHEDULE_INSPECTION",
        oldValue: { status: locked.status },
        newValue: {
          status: nextStatus,
          inspectionId: inspection.id,
          scheduledDate: input.scheduledDate,
        },
      },
      tx
    );

    await notifyPackageUsers(
      {
        packageId: locked.packageId,
        roles: [UserRole.CONTRACTOR],
        companyId: locked.companyId,
        title: `Inspection Scheduled: ${locked.rfiNumber}`,
        message: `${actor.name} scheduled inspection for ${updated.layer.name} (${formatChainageRange(locked.startChainage, locked.endChainage)}).`,
        type: NotificationType.INFO,
        entityType: "RFI",
        entityId: rfiId,
        excludeUserId: actor.id,
      },
      tx
    );

    return { rfi: updated, inspection };
  });
}

export async function markRfiInspected(
  rfiId: string,
  input: { notes?: string; expectedVersion?: number },
  actor: AuthenticatedUser
) {
  return prisma.$transaction(async (tx) => {
    const locked = await lockAndVerifyRfi(tx, rfiId, input.expectedVersion);
    await assertPackageAccess(actor, locked.packageId);

    let nextStatus: RFIStatus;
    try {
      nextStatus = assertValidRFITransition(
        locked.status,
        "MARK_INSPECTED",
        actor.role
      );
    } catch (err) {
      if (locked.status !== RFIStatus.SCHEDULED && actor.role === UserRole.ENGINEER) {
        throw new ConflictError(
          "Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status."
        );
      }
      throw err;
    }

    const now = new Date();
    const pendingInspection = await tx.inspection.findFirst({
      where: { rfiId, outcome: InspectionOutcome.PENDING },
      orderBy: { createdAt: "desc" },
    });

    if (pendingInspection) {
      await tx.inspection.update({
        where: { id: pendingInspection.id },
        data: {
          inspectedAt: now,
          notes: input.notes ?? pendingInspection.notes,
        },
      });
    } else {
      await tx.inspection.create({
        data: {
          rfiId,
          inspectorId: actor.id,
          scheduledDate: now,
          inspectedAt: now,
          notes: input.notes ?? "Field inspection completed",
          outcome: InspectionOutcome.PENDING,
        },
      });
    }

    const updated = await tx.rFI.update({
      where: { id: rfiId },
      data: {
        status: nextStatus,
        assignedEngineerId: actor.id,
        inspectedAt: now,
        version: { increment: 1 },
      },
      include: { package: true, layer: true, company: true },
    });

    await tx.rFIStatusHistory.create({
      data: {
        rfiId,
        fromStatus: locked.status,
        toStatus: nextStatus,
        changedById: actor.id,
        comment: input.notes ?? "Field inspection recorded",
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: rfiId,
        action: "RFI_MARK_INSPECTED",
        oldValue: { status: locked.status },
        newValue: { status: nextStatus, inspectedAt: now },
      },
      tx
    );

    return updated;
  });
}

export async function approveFullRfi(
  rfiId: string,
  input: { notes?: string; expectedVersion?: number },
  actor: AuthenticatedUser
) {
  return prisma.$transaction(async (tx) => {
    const locked = await lockAndVerifyRfi(tx, rfiId, input.expectedVersion);
    await assertPackageAccess(actor, locked.packageId);

    if (
      (locked.status === RFIStatus.APPROVED ||
        locked.status === RFIStatus.REJECTED ||
        locked.status === RFIStatus.PARTLY_APPROVED) &&
      (actor.role === UserRole.ENGINEER || actor.role === UserRole.ADMIN)
    ) {
      throw new ConflictError(
        "Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status."
      );
    }

    const nextStatus = assertValidRFITransition(locked.status, "APPROVE", actor.role);

    // Re-verify lower layer coverage and non-overlap inside transaction before committing approval
    await validateLayerDependencyAndOverlap(
      {
        packageId: locked.packageId,
        layerId: locked.layerId,
        startChainage: locked.startChainage,
        endChainage: locked.endChainage,
        excludeRfiId: locked.id,
      },
      tx
    );

    const now = new Date();
    const inspection = await finalizeInspectionRecord(
      tx,
      rfiId,
      actor.id,
      InspectionOutcome.PASSED,
      input.notes,
      now
    );

    const segment = await tx.approvalSegment.create({
      data: {
        rfiId,
        inspectionId: inspection.id,
        packageId: locked.packageId,
        layerId: locked.layerId,
        startChainage: locked.startChainage,
        endChainage: locked.endChainage,
        status: ApprovalSegmentStatus.ACTIVE,
        approvedById: actor.id,
        approvedAt: now,
      },
    });

    const updated = await tx.rFI.update({
      where: { id: rfiId },
      data: {
        status: nextStatus,
        assignedEngineerId: actor.id,
        decidedAt: now,
        version: { increment: 1 },
      },
      include: { package: true, layer: true, company: true },
    });

    await tx.rFIStatusHistory.create({
      data: {
        rfiId,
        fromStatus: locked.status,
        toStatus: nextStatus,
        changedById: actor.id,
        comment:
          input.notes ??
          `Full approval granted for ${formatChainageRange(locked.startChainage, locked.endChainage)}`,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: rfiId,
        action: "RFI_APPROVE_FULL",
        oldValue: { status: locked.status, version: locked.version },
        newValue: {
          status: nextStatus,
          version: updated.version,
          approvedSegmentId: segment.id,
          range: formatChainageRange(locked.startChainage, locked.endChainage),
        },
      },
      tx
    );

    await notifyPackageUsers(
      {
        packageId: locked.packageId,
        roles: [UserRole.CONTRACTOR, UserRole.PROJECT_MANAGER],
        companyId: locked.companyId,
        title: `RFI Approved: ${locked.rfiNumber}`,
        message: `${updated.layer.name} (${formatChainageRange(locked.startChainage, locked.endChainage)}) approved by ${actor.name}.`,
        type: NotificationType.SUCCESS,
        entityType: "RFI",
        entityId: rfiId,
        excludeUserId: actor.id,
      },
      tx
    );

    return { rfi: updated, approvedSegment: segment };
  });
}

export interface PartialApprovalSegmentInput {
  startChainage: number;
  endChainage: number;
  reason?: string;
}

export async function partialApproveRfi(
  rfiId: string,
  input: {
    approvedSegments: Array<{ startChainage: number; endChainage: number }>;
    rejectedSegments: Array<{
      startChainage: number;
      endChainage: number;
      reason: string;
    }>;
    notes?: string;
    expectedVersion?: number;
  },
  actor: AuthenticatedUser
) {
  return prisma.$transaction(async (tx) => {
    const locked = await lockAndVerifyRfi(tx, rfiId, input.expectedVersion);
    await assertPackageAccess(actor, locked.packageId);

    if (
      (locked.status === RFIStatus.APPROVED ||
        locked.status === RFIStatus.REJECTED ||
        locked.status === RFIStatus.PARTLY_APPROVED) &&
      (actor.role === UserRole.ENGINEER || actor.role === UserRole.ADMIN)
    ) {
      throw new ConflictError(
        "Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status."
      );
    }

    const nextStatus = assertValidRFITransition(
      locked.status,
      "PARTIAL_APPROVE",
      actor.role
    );

    const approvedIntervals: ChainageInterval[] = input.approvedSegments.map((s) => ({
      start: s.startChainage,
      end: s.endChainage,
    }));
    const rejectedIntervals: ChainageInterval[] = input.rejectedSegments.map((s) => ({
      start: s.startChainage,
      end: s.endChainage,
    }));

    for (const r of input.rejectedSegments) {
      if (!r.reason || r.reason.trim().length < 3) {
        throw new ValidationError(
          "Every rejected segment must include a clear rejection reason."
        );
      }
    }

    validatePartialApprovalRanges(
      { start: locked.startChainage, end: locked.endChainage },
      approvedIntervals,
      rejectedIntervals
    );

    // Verify lower layer coverage for approved intervals inside transaction
    await validateLayerDependencyAndOverlap(
      {
        packageId: locked.packageId,
        layerId: locked.layerId,
        startChainage: locked.startChainage,
        endChainage: locked.endChainage,
        excludeRfiId: locked.id,
      },
      tx
    );

    const now = new Date();
    const inspection = await finalizeInspectionRecord(
      tx,
      rfiId,
      actor.id,
      InspectionOutcome.PARTIAL,
      input.notes,
      now
    );

    const createdApproved = [];
    for (const seg of input.approvedSegments) {
      const created = await tx.approvalSegment.create({
        data: {
          rfiId,
          inspectionId: inspection.id,
          packageId: locked.packageId,
          layerId: locked.layerId,
          startChainage: seg.startChainage,
          endChainage: seg.endChainage,
          status: ApprovalSegmentStatus.ACTIVE,
          approvedById: actor.id,
          approvedAt: now,
        },
      });
      createdApproved.push(created);
    }

    const rootId = locked.rootRfiId ?? locked.id;
    const rootRfi = await tx.rFI.findUnique({ where: { id: rootId } });
    if (!rootRfi) throw new NotFoundError("Root RFI not found.");

    const maxRevAgg = await tx.rFI.aggregate({
      where: { rootRfiId: rootId },
      _max: { revisionNumber: true },
    });
    let nextRevNum = (maxRevAgg._max.revisionNumber ?? 0) + 1;

    const createdRejected = [];
    const createdRevisions = [];

    for (const rej of input.rejectedSegments) {
      const rejRecord = await tx.rejectionSegment.create({
        data: {
          rfiId,
          inspectionId: inspection.id,
          packageId: locked.packageId,
          layerId: locked.layerId,
          startChainage: rej.startChainage,
          endChainage: rej.endChainage,
          reason: rej.reason.trim(),
          rejectedById: actor.id,
          rejectedAt: now,
        },
      });
      createdRejected.push(rejRecord);

      // Automatically create revision RFI (DRAFT) for the rejected portion
      const revNumberStr = `${rootRfi.rfiNumber}/R${nextRevNum}`;
      const revRfi = await tx.rFI.create({
        data: {
          rfiNumber: revNumberStr,
          sequenceNumber: rootRfi.sequenceNumber,
          revisionNumber: nextRevNum,
          parentRfiId: locked.id,
          rootRfiId: rootId,
          packageId: locked.packageId,
          layerId: locked.layerId,
          companyId: locked.companyId,
          createdById: actor.id,
          startChainage: rej.startChainage,
          endChainage: rej.endChainage,
          workLocation: locked.workLocation,
          description: `Corrective revision for rejected segment of ${locked.rfiNumber}: ${rej.reason.trim()}`,
          status: RFIStatus.DRAFT,
        },
      });

      await tx.rFIRevision.create({
        data: {
          originalRfiId: rootId,
          parentRfiId: locked.id,
          revisedRfiId: revRfi.id,
          revisionNumber: nextRevNum,
          rejectedStartChainage: rej.startChainage,
          rejectedEndChainage: rej.endChainage,
          reason: rej.reason.trim(),
          createdById: actor.id,
        },
      });

      await tx.rFIStatusHistory.create({
        data: {
          rfiId: revRfi.id,
          fromStatus: null,
          toStatus: RFIStatus.DRAFT,
          changedById: actor.id,
          comment: `Auto-generated revision ${revNumberStr} for rejected stretch ${formatChainageRange(rej.startChainage, rej.endChainage)}`,
        },
      });

      createdRevisions.push(revRfi);
      nextRevNum++;
    }

    const combinedReason = input.rejectedSegments
      .map(
        (r) =>
          `${formatChainageRange(r.startChainage, r.endChainage)}: ${r.reason.trim()}`
      )
      .join(" | ");

    const updated = await tx.rFI.update({
      where: { id: rfiId },
      data: {
        status: nextStatus,
        assignedEngineerId: actor.id,
        rejectionReason: combinedReason,
        decidedAt: now,
        version: { increment: 1 },
      },
      include: { package: true, layer: true, company: true },
    });

    await tx.rFIStatusHistory.create({
      data: {
        rfiId,
        fromStatus: locked.status,
        toStatus: nextStatus,
        changedById: actor.id,
        comment: `Partial approval recorded. Approved: ${input.approvedSegments
          .map((s) => formatChainageRange(s.startChainage, s.endChainage))
          .join(", ")}. Rejected: ${combinedReason}`,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: rfiId,
        action: "RFI_PARTIAL_APPROVAL",
        oldValue: { status: locked.status, version: locked.version },
        newValue: {
          status: nextStatus,
          version: updated.version,
          approvedSegments: input.approvedSegments,
          rejectedSegments: input.rejectedSegments,
          createdRevisions: createdRevisions.map((r) => r.rfiNumber),
        },
      },
      tx
    );

    await notifyPackageUsers(
      {
        packageId: locked.packageId,
        roles: [UserRole.CONTRACTOR],
        companyId: locked.companyId,
        title: `RFI Partly Approved: ${locked.rfiNumber}`,
        message: `${createdRevisions.map((r) => r.rfiNumber).join(", ")} created as draft revision(s) for rejected stretch(es).`,
        type: NotificationType.WARNING,
        entityType: "RFI",
        entityId: rfiId,
        excludeUserId: actor.id,
      },
      tx
    );

    return {
      rfi: updated,
      approvedSegments: createdApproved,
      rejectedSegments: createdRejected,
      createdRevisions,
    };
  });
}

export async function rejectFullRfi(
  rfiId: string,
  input: { reason: string; notes?: string; expectedVersion?: number },
  actor: AuthenticatedUser
) {
  if (!input.reason || input.reason.trim().length < 3) {
    throw new ValidationError("A rejection reason is required.");
  }

  return prisma.$transaction(async (tx) => {
    const locked = await lockAndVerifyRfi(tx, rfiId, input.expectedVersion);
    await assertPackageAccess(actor, locked.packageId);

    if (
      (locked.status === RFIStatus.APPROVED ||
        locked.status === RFIStatus.REJECTED ||
        locked.status === RFIStatus.PARTLY_APPROVED) &&
      (actor.role === UserRole.ENGINEER || actor.role === UserRole.ADMIN)
    ) {
      throw new ConflictError(
        "Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status."
      );
    }

    const nextStatus = assertValidRFITransition(locked.status, "REJECT", actor.role);
    const now = new Date();
    const inspection = await finalizeInspectionRecord(
      tx,
      rfiId,
      actor.id,
      InspectionOutcome.FAILED,
      input.notes ?? input.reason,
      now
    );

    const rejSegment = await tx.rejectionSegment.create({
      data: {
        rfiId,
        inspectionId: inspection.id,
        packageId: locked.packageId,
        layerId: locked.layerId,
        startChainage: locked.startChainage,
        endChainage: locked.endChainage,
        reason: input.reason.trim(),
        rejectedById: actor.id,
        rejectedAt: now,
      },
    });

    const updated = await tx.rFI.update({
      where: { id: rfiId },
      data: {
        status: nextStatus,
        assignedEngineerId: actor.id,
        rejectionReason: input.reason.trim(),
        decidedAt: now,
        version: { increment: 1 },
      },
      include: { package: true, layer: true, company: true },
    });

    await tx.rFIStatusHistory.create({
      data: {
        rfiId,
        fromStatus: locked.status,
        toStatus: nextStatus,
        changedById: actor.id,
        comment: `RFI rejected: ${input.reason.trim()}`,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: rfiId,
        action: "RFI_REJECT_FULL",
        oldValue: { status: locked.status, version: locked.version },
        newValue: {
          status: nextStatus,
          version: updated.version,
          reason: input.reason.trim(),
        },
      },
      tx
    );

    await notifyPackageUsers(
      {
        packageId: locked.packageId,
        roles: [UserRole.CONTRACTOR],
        companyId: locked.companyId,
        title: `RFI Rejected: ${locked.rfiNumber}`,
        message: `Rejected on ${formatChainageRange(locked.startChainage, locked.endChainage)}: ${input.reason.trim()}`,
        type: NotificationType.ERROR,
        entityType: "RFI",
        entityId: rfiId,
        excludeUserId: actor.id,
      },
      tx
    );

    return { rfi: updated, rejectionSegment: rejSegment };
  });
}

/**
 * Variant B: Revoke an existing ACTIVE approval segment with a mandatory reason.
 * - Changes ApprovalSegment status to REVOKED (never deletes historical approvals/inspections)
 * - Flags intersecting upper-layer RFIs as AT_RISK
 * - Writes AuditLog and notifications
 */
export async function revokeApprovalSegment(
  segmentId: string,
  reason: string,
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.ENGINEER && actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only authorized Engineers or Admins can revoke approvals.");
  }
  if (!reason || reason.trim().length < 5) {
    throw new ValidationError(
      "A mandatory revocation reason (at least 5 characters) is required."
    );
  }

  return prisma.$transaction(async (tx) => {
    const segment = await tx.approvalSegment.findUnique({
      where: { id: segmentId },
      include: {
        rfi: { include: { package: true, layer: true, company: true } },
        layer: true,
        package: true,
      },
    });
    if (!segment) throw new NotFoundError("Approval segment not found.");

    await assertPackageAccess(actor, segment.packageId);

    if (segment.status === ApprovalSegmentStatus.REVOKED) {
      throw new ConflictError("This approval segment has already been revoked.");
    }

    const now = new Date();
    const cleanReason = reason.trim();

    const revokedSegment = await tx.approvalSegment.update({
      where: { id: segmentId },
      data: {
        status: ApprovalSegmentStatus.REVOKED,
        revokedById: actor.id,
        revokedAt: now,
        revocationReason: cleanReason,
      },
    });

    // Identify and flag all intersecting upper-layer RFIs as AT_RISK
    const affectedUpperRfis = await findIntersectingUpperLayerRfis(
      segment.packageId,
      segment.layer.orderIndex,
      { start: segment.startChainage, end: segment.endChainage },
      tx
    );

    const flaggedRfis = [];
    for (const upperRfi of affectedUpperRfis) {
      const atRiskReason = `${segment.layer.name} approval revoked on ${formatChainageRange(segment.startChainage, segment.endChainage)} (${segment.rfi.rfiNumber}): ${cleanReason}`;
      const updatedUpper = await tx.rFI.update({
        where: { id: upperRfi.id },
        data: {
          isAtRisk: true,
          atRiskReason,
          version: { increment: 1 },
        },
        include: { layer: true },
      });

      await tx.rFIStatusHistory.create({
        data: {
          rfiId: upperRfi.id,
          fromStatus: upperRfi.status,
          toStatus: upperRfi.status,
          changedById: actor.id,
          comment: `Flagged AT_RISK due to lower-layer approval revocation: ${atRiskReason}`,
        },
      });

      flaggedRfis.push(updatedUpper);
    }

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "ApprovalSegment",
        entityId: segmentId,
        action: "APPROVAL_REVOKED",
        oldValue: {
          status: ApprovalSegmentStatus.ACTIVE,
          rfiNumber: segment.rfi.rfiNumber,
          range: formatChainageRange(segment.startChainage, segment.endChainage),
        },
        newValue: {
          status: ApprovalSegmentStatus.REVOKED,
          revocationReason: cleanReason,
          affectedUpperRfis: flaggedRfis.map((r) => r.rfiNumber),
        },
      },
      tx
    );

    await notifyPackageUsers(
      {
        packageId: segment.packageId,
        roles: [UserRole.CONTRACTOR, UserRole.PROJECT_MANAGER, UserRole.ENGINEER],
        title: `Approval Revoked: ${segment.rfi.rfiNumber}`,
        message: `${segment.layer.name} (${formatChainageRange(segment.startChainage, segment.endChainage)}) revoked: ${cleanReason}. ${flaggedRfis.length} upper-layer RFI(s) flagged AT_RISK.`,
        type: NotificationType.ERROR,
        entityType: "RFI",
        entityId: segment.rfiId,
        excludeUserId: actor.id,
      },
      tx
    );

    return {
      revokedSegment,
      affectedUpperRfis: flaggedRfis,
    };
  });
}

async function finalizeInspectionRecord(
  tx: PrismaTx,
  rfiId: string,
  inspectorId: string,
  outcome: InspectionOutcome,
  notes: string | undefined,
  now: Date
) {
  const existing = await tx.inspection.findFirst({
    where: { rfiId },
    orderBy: { createdAt: "desc" },
  });

  if (existing) {
    return tx.inspection.update({
      where: { id: existing.id },
      data: {
        outcome,
        inspectedAt: existing.inspectedAt ?? now,
        notes: notes ?? existing.notes,
      },
    });
  }

  return tx.inspection.create({
    data: {
      rfiId,
      inspectorId,
      scheduledDate: now,
      inspectedAt: now,
      outcome,
      notes: notes ?? null,
    },
  });
}
