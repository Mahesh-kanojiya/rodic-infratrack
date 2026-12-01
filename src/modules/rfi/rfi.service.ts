import {
  ApprovalSegmentStatus,
  NotificationType,
  Prisma,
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
import {
  AuthenticatedUser,
  assertPackageAccess,
  getAccessiblePackageIds,
} from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";
import {
  formatChainageRange,
  validateChainageRange,
} from "@/modules/chainage/chainage";
import {
  validateDraftChainageBounds,
  validateLayerDependencyAndOverlap,
} from "@/modules/layers/layer-dependency.service";
import { notifyPackageUsers } from "@/modules/notifications/notifications.service";
import { assertValidRFITransition } from "@/modules/rfi/state-machine";

export interface CreateRFIInput {
  packageId: string;
  layerId: string;
  startChainage: number;
  endChainage: number;
  workLocation?: string;
  description?: string;
  submitImmediately?: boolean;
}

export async function generateNextRfiIdentity(
  packageId: string,
  layerId: string,
  tx: PrismaTx
): Promise<{ sequenceNumber: number; rfiNumber: string }> {
  const [pkg, layer, agg] = await Promise.all([
    tx.package.findUnique({ where: { id: packageId } }),
    tx.constructionLayer.findUnique({ where: { id: layerId } }),
    tx.rFI.aggregate({
      where: { packageId, layerId },
      _max: { sequenceNumber: true },
    }),
  ]);

  if (!pkg) throw new NotFoundError("Package not found.");
  if (!layer) throw new NotFoundError("Construction layer not found.");

  const sequenceNumber = (agg._max.sequenceNumber ?? 0) + 1;
  const paddedSeq = String(sequenceNumber).padStart(4, "0");
  const rfiNumber = `${pkg.code}/${layer.code}/${paddedSeq}`;
  return { sequenceNumber, rfiNumber };
}

export async function createRfi(
  input: CreateRFIInput,
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.CONTRACTOR && actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only contractors or admins can create RFIs.");
  }

  await assertPackageAccess(actor, input.packageId);

  let companyId = actor.companyId;
  if (!companyId && actor.role === UserRole.ADMIN) {
    // Allow admin to pick the package's assigned contractor company if admin has no company
    const pkgCompany = await prisma.packageAssignment.findFirst({
      where: { packageId: input.packageId, companyId: { not: null } },
      select: { companyId: true },
    });
    companyId = pkgCompany?.companyId ?? null;
  }
  if (!companyId) {
    throw new ValidationError(
      "Your user account must belong to a contractor company (or package must have an assigned contractor) to create an RFI."
    );
  }

  return prisma.$transaction(async (tx) => {
    if (input.submitImmediately) {
      await validateLayerDependencyAndOverlap(
        {
          packageId: input.packageId,
          layerId: input.layerId,
          startChainage: input.startChainage,
          endChainage: input.endChainage,
        },
        tx
      );
    } else {
      await validateDraftChainageBounds(
        input.packageId,
        input.startChainage,
        input.endChainage,
        tx
      );
    }

    const { sequenceNumber, rfiNumber } = await generateNextRfiIdentity(
      input.packageId,
      input.layerId,
      tx
    );

    const status = input.submitImmediately
      ? RFIStatus.SUBMITTED
      : RFIStatus.DRAFT;

    const rfi = await tx.rFI.create({
      data: {
        rfiNumber,
        sequenceNumber,
        revisionNumber: 0,
        packageId: input.packageId,
        layerId: input.layerId,
        companyId,
        createdById: actor.id,
        startChainage: input.startChainage,
        endChainage: input.endChainage,
        workLocation: input.workLocation ?? null,
        description: input.description ?? null,
        status,
        submittedAt: input.submitImmediately ? new Date() : null,
      },
      include: {
        package: true,
        layer: true,
        company: true,
      },
    });

    await tx.rFI.update({
      where: { id: rfi.id },
      data: { rootRfiId: rfi.id },
    });

    await tx.rFIStatusHistory.create({
      data: {
        rfiId: rfi.id,
        fromStatus: null,
        toStatus: status,
        changedById: actor.id,
        comment: input.submitImmediately
          ? "RFI created and submitted for inspection"
          : "Draft RFI saved",
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: rfi.id,
        action: input.submitImmediately ? "RFI_CREATE_AND_SUBMIT" : "RFI_CREATE_DRAFT",
        newValue: {
          rfiNumber: rfi.rfiNumber,
          status,
          startChainage: rfi.startChainage,
          endChainage: rfi.endChainage,
          layer: rfi.layer.name,
        },
      },
      tx
    );

    if (input.submitImmediately) {
      await notifyPackageUsers(
        {
          packageId: rfi.packageId,
          roles: [UserRole.ENGINEER],
          title: `New RFI Submitted: ${rfi.rfiNumber}`,
          message: `${rfi.layer.name} (${formatChainageRange(rfi.startChainage, rfi.endChainage)}) submitted by ${rfi.company.name}.`,
          type: NotificationType.ACTION_REQUIRED,
          entityType: "RFI",
          entityId: rfi.id,
          excludeUserId: actor.id,
        },
        tx
      );
    }

    return rfi;
  });
}

export async function updateDraftRfi(
  rfiId: string,
  input: {
    startChainage?: number;
    endChainage?: number;
    workLocation?: string;
    description?: string;
  },
  actor: AuthenticatedUser
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.rFI.findUnique({
      where: { id: rfiId },
      include: { package: true, layer: true },
    });
    if (!existing) throw new NotFoundError("RFI not found.");

    await assertRfiOwnershipOrAccess(actor, existing);
    assertValidRFITransition(existing.status, "SAVE_DRAFT", actor.role);

    const startChainage = input.startChainage ?? existing.startChainage;
    const endChainage = input.endChainage ?? existing.endChainage;
    validateChainageRange(startChainage, endChainage, {
      min: existing.package.startChainage,
      max: existing.package.endChainage,
    });

    const updated = await tx.rFI.update({
      where: { id: rfiId },
      data: {
        startChainage,
        endChainage,
        workLocation:
          input.workLocation !== undefined ? input.workLocation : existing.workLocation,
        description:
          input.description !== undefined ? input.description : existing.description,
        version: { increment: 1 },
      },
      include: { package: true, layer: true, company: true },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: rfiId,
        action: "RFI_UPDATE_DRAFT",
        oldValue: {
          startChainage: existing.startChainage,
          endChainage: existing.endChainage,
        },
        newValue: {
          startChainage: updated.startChainage,
          endChainage: updated.endChainage,
        },
      },
      tx
    );

    return updated;
  });
}

export async function submitRfi(rfiId: string, actor: AuthenticatedUser) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.rFI.findUnique({
      where: { id: rfiId },
      include: { package: true, layer: true, company: true },
    });
    if (!existing) throw new NotFoundError("RFI not found.");

    await assertRfiOwnershipOrAccess(actor, existing);
    const nextStatus = assertValidRFITransition(existing.status, "SUBMIT", actor.role);

    await validateLayerDependencyAndOverlap(
      {
        packageId: existing.packageId,
        layerId: existing.layerId,
        startChainage: existing.startChainage,
        endChainage: existing.endChainage,
        excludeRfiId: existing.id,
      },
      tx
    );

    const updated = await tx.rFI.update({
      where: { id: rfiId },
      data: {
        status: nextStatus,
        submittedAt: new Date(),
        version: { increment: 1 },
      },
      include: { package: true, layer: true, company: true },
    });

    await tx.rFIStatusHistory.create({
      data: {
        rfiId,
        fromStatus: existing.status,
        toStatus: nextStatus,
        changedById: actor.id,
        comment: "RFI submitted for engineer inspection",
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: rfiId,
        action: "RFI_SUBMIT",
        oldValue: { status: existing.status },
        newValue: { status: nextStatus, rfiNumber: existing.rfiNumber },
      },
      tx
    );

    await notifyPackageUsers(
      {
        packageId: existing.packageId,
        roles: [UserRole.ENGINEER],
        title: `RFI Submitted: ${existing.rfiNumber}`,
        message: `${existing.layer.name} (${formatChainageRange(existing.startChainage, existing.endChainage)}) is awaiting inspection scheduling.`,
        type: NotificationType.ACTION_REQUIRED,
        entityType: "RFI",
        entityId: rfiId,
        excludeUserId: actor.id,
      },
      tx
    );

    return updated;
  });
}

/**
 * Creates and submits a revision RFI for a rejected (or partly approved) RFI.
 */
export async function createRevisionRfi(
  parentRfiId: string,
  input: {
    startChainage?: number;
    endChainage?: number;
    description?: string;
    workLocation?: string;
    submitImmediately?: boolean;
  },
  actor: AuthenticatedUser
) {
  return prisma.$transaction(async (tx) => {
    const parent = await tx.rFI.findUnique({
      where: { id: parentRfiId },
      include: {
        package: true,
        layer: true,
        company: true,
        rejectionSegments: true,
      },
    });
    if (!parent) throw new NotFoundError("Original RFI not found.");

    await assertRfiOwnershipOrAccess(actor, parent);
    assertValidRFITransition(parent.status, "RESUBMIT_REVISION", actor.role);

    const rootId = parent.rootRfiId ?? parent.id;
    const rootRfi = await tx.rFI.findUnique({ where: { id: rootId } });
    if (!rootRfi) throw new NotFoundError("Root RFI not found.");

    // Determine rejected bounds if not supplied
    const defaultRejected = parent.rejectionSegments[0];
    const startChainage =
      input.startChainage ?? defaultRejected?.startChainage ?? parent.startChainage;
    const endChainage =
      input.endChainage ?? defaultRejected?.endChainage ?? parent.endChainage;

    const shouldSubmit = input.submitImmediately ?? true;
    if (shouldSubmit) {
      await validateLayerDependencyAndOverlap(
        {
          packageId: parent.packageId,
          layerId: parent.layerId,
          startChainage,
          endChainage,
        },
        tx
      );
    } else {
      await validateDraftChainageBounds(parent.packageId, startChainage, endChainage, tx);
    }

    const maxRev = await tx.rFI.aggregate({
      where: { rootRfiId: rootId },
      _max: { revisionNumber: true },
    });
    const nextRevNumber = (maxRev._max.revisionNumber ?? 0) + 1;
    const baseNumber = rootRfi.rfiNumber;
    const rfiNumber = `${baseNumber}/R${nextRevNumber}`;
    const targetStatus = shouldSubmit ? RFIStatus.SUBMITTED : RFIStatus.DRAFT;

    const revised = await tx.rFI.create({
      data: {
        rfiNumber,
        sequenceNumber: rootRfi.sequenceNumber,
        revisionNumber: nextRevNumber,
        parentRfiId: parent.id,
        rootRfiId: rootId,
        packageId: parent.packageId,
        layerId: parent.layerId,
        companyId: parent.companyId,
        createdById: actor.id,
        startChainage,
        endChainage,
        workLocation: input.workLocation ?? parent.workLocation,
        description:
          input.description ??
          `Rectification revision for ${parent.rfiNumber}: ${parent.rejectionReason ?? "Rework completed"}`,
        status: targetStatus,
        submittedAt: shouldSubmit ? new Date() : null,
      },
      include: { package: true, layer: true, company: true },
    });

    await tx.rFIRevision.create({
      data: {
        originalRfiId: rootId,
        parentRfiId: parent.id,
        revisedRfiId: revised.id,
        revisionNumber: nextRevNumber,
        rejectedStartChainage: startChainage,
        rejectedEndChainage: endChainage,
        reason: parent.rejectionReason ?? "Contractor corrective resubmission",
        createdById: actor.id,
      },
    });

    await tx.rFIStatusHistory.create({
      data: {
        rfiId: revised.id,
        fromStatus: null,
        toStatus: targetStatus,
        changedById: actor.id,
        comment: `Created revision ${rfiNumber} from ${parent.rfiNumber}`,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "RFI",
        entityId: revised.id,
        action: "RFI_CREATE_REVISION",
        oldValue: { parentRfiId: parent.id, parentRfiNumber: parent.rfiNumber },
        newValue: {
          revisedRfiId: revised.id,
          rfiNumber: revised.rfiNumber,
          startChainage,
          endChainage,
          status: targetStatus,
        },
      },
      tx
    );

    if (shouldSubmit) {
      await notifyPackageUsers(
        {
          packageId: revised.packageId,
          roles: [UserRole.ENGINEER],
          title: `Revision Submitted: ${revised.rfiNumber}`,
          message: `Corrective revision for ${parent.rfiNumber} (${formatChainageRange(startChainage, endChainage)}) submitted.`,
          type: NotificationType.ACTION_REQUIRED,
          entityType: "RFI",
          entityId: revised.id,
          excludeUserId: actor.id,
        },
        tx
      );
    }

    return revised;
  });
}

export async function assertRfiOwnershipOrAccess(
  actor: AuthenticatedUser,
  rfi: { packageId: string; companyId: string }
): Promise<void> {
  if (actor.role === UserRole.ADMIN) return;

  await assertPackageAccess(actor, rfi.packageId);

  if (actor.role === UserRole.CONTRACTOR) {
    if (!actor.companyId || actor.companyId !== rfi.companyId) {
      throw new ForbiddenError("Contractors can only access RFIs belonging to their own company.");
    }
  }
}

export interface ListRFIFilters {
  packageId?: string;
  layerId?: string;
  status?: RFIStatus;
  atRiskOnly?: boolean;
  search?: string;
}

export async function listRfis(actor: AuthenticatedUser, filters: ListRFIFilters) {
  const accessiblePkgIds = await getAccessiblePackageIds(actor);

  const where: Prisma.RFIWhereInput = {
    ...(accessiblePkgIds !== null ? { packageId: { in: accessiblePkgIds } } : {}),
    ...(actor.role === UserRole.CONTRACTOR
      ? { companyId: actor.companyId ?? "__NONE__" }
      : {}),
    ...(filters.packageId ? { packageId: filters.packageId } : {}),
    ...(filters.layerId ? { layerId: filters.layerId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.atRiskOnly ? { isAtRisk: true } : {}),
    ...(filters.search
      ? {
          OR: [
            { rfiNumber: { contains: filters.search, mode: "insensitive" } },
            { description: { contains: filters.search, mode: "insensitive" } },
            { workLocation: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  return prisma.rFI.findMany({
    where,
    include: {
      package: { select: { id: true, code: true, name: true } },
      layer: { select: { id: true, code: true, name: true, orderIndex: true } },
      company: { select: { id: true, code: true, name: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      assignedEngineer: { select: { id: true, name: true, email: true } },
      approvalSegments: {
        select: {
          id: true,
          startChainage: true,
          endChainage: true,
          status: true,
          approvedAt: true,
          revokedAt: true,
          revocationReason: true,
        },
      },
      rejectionSegments: {
        select: {
          id: true,
          startChainage: true,
          endChainage: true,
          reason: true,
          rejectedAt: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }],
  });
}

export async function getRfiDetails(rfiId: string, actor: AuthenticatedUser) {
  const rfi = await prisma.rFI.findUnique({
    where: { id: rfiId },
    include: {
      package: true,
      layer: true,
      company: true,
      createdBy: { select: { id: true, name: true, email: true, role: true } },
      assignedEngineer: { select: { id: true, name: true, email: true, role: true } },
      parentRfi: {
        select: { id: true, rfiNumber: true, status: true, revisionNumber: true },
      },
      childRevisions: {
        select: {
          id: true,
          rfiNumber: true,
          status: true,
          revisionNumber: true,
          startChainage: true,
          endChainage: true,
          createdAt: true,
        },
        orderBy: { revisionNumber: "asc" },
      },
      statusHistory: {
        include: {
          changedBy: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      inspections: {
        include: {
          inspector: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      approvalSegments: {
        include: {
          approvedBy: { select: { id: true, name: true, email: true } },
          revokedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { startChainage: "asc" },
      },
      rejectionSegments: {
        include: {
          rejectedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { startChainage: "asc" },
      },
    },
  });

  if (!rfi) throw new NotFoundError("RFI not found.");
  await assertRfiOwnershipOrAccess(actor, rfi);

  const rootId = rfi.rootRfiId ?? rfi.id;
  const revisionFamily = await prisma.rFI.findMany({
    where: { rootRfiId: rootId },
    select: {
      id: true,
      rfiNumber: true,
      revisionNumber: true,
      status: true,
      startChainage: true,
      endChainage: true,
      isAtRisk: true,
      createdAt: true,
    },
    orderBy: { revisionNumber: "asc" },
  });

  const activeApprovedMetres = rfi.approvalSegments
    .filter((s) => s.status === ApprovalSegmentStatus.ACTIVE)
    .reduce((sum, s) => sum + (s.endChainage - s.startChainage), 0);

  return {
    ...rfi,
    revisionFamily,
    activeApprovedMetres,
  };
}
