import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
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
import { validateChainageRange } from "@/modules/chainage/chainage";

export async function listPackages(actor: AuthenticatedUser) {
  const accessibleIds = await getAccessiblePackageIds(actor);

  return prisma.package.findMany({
    where: {
      ...(accessibleIds !== null ? { id: { in: accessibleIds } } : {}),
    },
    include: {
      assignments: {
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          company: { select: { id: true, code: true, name: true } },
        },
      },
      _count: {
        select: { rfis: true },
      },
    },
    orderBy: { code: "asc" },
  });
}

export async function getPackageById(packageId: string, actor: AuthenticatedUser) {
  await assertPackageAccess(actor, packageId);
  const pkg = await prisma.package.findUnique({
    where: { id: packageId },
    include: {
      assignments: {
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          company: { select: { id: true, code: true, name: true } },
        },
      },
    },
  });
  if (!pkg) throw new NotFoundError("Road package not found.");
  return pkg;
}

export async function createPackage(
  input: {
    code: string;
    name: string;
    description?: string;
    startChainage: number;
    endChainage: number;
  },
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only Admins can create road packages.");
  }

  validateChainageRange(input.startChainage, input.endChainage);
  const code = input.code.trim().toUpperCase();

  const existing = await prisma.package.findUnique({ where: { code } });
  if (existing) {
    throw new ConflictError(`Package code "${code}" already exists.`);
  }

  return prisma.$transaction(async (tx) => {
    const pkg = await tx.package.create({
      data: {
        code,
        name: input.name.trim(),
        description: input.description?.trim() ?? null,
        startChainage: input.startChainage,
        endChainage: input.endChainage,
        isActive: true,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "Package",
        entityId: pkg.id,
        action: "PACKAGE_CREATE",
        newValue: {
          code: pkg.code,
          name: pkg.name,
          startChainage: pkg.startChainage,
          endChainage: pkg.endChainage,
        },
      },
      tx
    );

    return pkg;
  });
}

export async function updatePackage(
  packageId: string,
  input: {
    name?: string;
    description?: string;
    startChainage?: number;
    endChainage?: number;
    isActive?: boolean;
  },
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only Admins can modify road packages.");
  }

  const existing = await prisma.package.findUnique({ where: { id: packageId } });
  if (!existing) throw new NotFoundError("Road package not found.");

  const startChainage = input.startChainage ?? existing.startChainage;
  const endChainage = input.endChainage ?? existing.endChainage;
  validateChainageRange(startChainage, endChainage);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.package.update({
      where: { id: packageId },
      data: {
        name: input.name?.trim(),
        description:
          input.description !== undefined
            ? input.description.trim()
            : existing.description,
        startChainage,
        endChainage,
        isActive: input.isActive,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "Package",
        entityId: packageId,
        action: "PACKAGE_UPDATE",
        oldValue: {
          name: existing.name,
          startChainage: existing.startChainage,
          endChainage: existing.endChainage,
          isActive: existing.isActive,
        },
        newValue: {
          name: updated.name,
          startChainage: updated.startChainage,
          endChainage: updated.endChainage,
          isActive: updated.isActive,
        },
      },
      tx
    );

    return updated;
  });
}

export async function assignToPackage(
  packageId: string,
  input: { userId?: string; companyId?: string; role: UserRole },
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only Admins can assign users or companies to packages.");
  }
  if (!input.userId && !input.companyId) {
    throw new ValidationError("Either userId or companyId must be provided.");
  }

  const pkg = await prisma.package.findUnique({ where: { id: packageId } });
  if (!pkg) throw new NotFoundError("Road package not found.");

  return prisma.$transaction(async (tx) => {
    const assignment = await tx.packageAssignment.create({
      data: {
        packageId,
        userId: input.userId ?? null,
        companyId: input.companyId ?? null,
        role: input.role,
      },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        company: { select: { id: true, code: true, name: true } },
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "PackageAssignment",
        entityId: assignment.id,
        action: "PACKAGE_ASSIGN",
        newValue: {
          packageCode: pkg.code,
          userId: input.userId,
          companyId: input.companyId,
          role: input.role,
        },
      },
      tx
    );

    return assignment;
  });
}

export async function listConstructionLayers() {
  return prisma.constructionLayer.findMany({
    orderBy: { orderIndex: "asc" },
  });
}

export async function upsertConstructionLayers(
  layers: Array<{
    id?: string;
    code: string;
    name: string;
    orderIndex: number;
    description?: string;
    isActive?: boolean;
  }>,
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only Admins can configure construction layers.");
  }

  const indices = layers.map((l) => l.orderIndex);
  if (new Set(indices).size !== indices.length) {
    throw new ValidationError("Layer orderIndex values must be unique.");
  }

  return prisma.$transaction(async (tx) => {
    // Temporarily shift orderIndex to avoid unique constraint collisions during reorder
    const existing = await tx.constructionLayer.findMany();
    for (let i = 0; i < existing.length; i++) {
      await tx.constructionLayer.update({
        where: { id: existing[i].id },
        data: { orderIndex: 1000 + i },
      });
    }

    const updated = [];
    for (const layer of layers) {
      const code = layer.code.trim().toUpperCase();
      const saved = await tx.constructionLayer.upsert({
        where: { code },
        update: {
          name: layer.name.trim(),
          orderIndex: layer.orderIndex,
          description: layer.description ?? null,
          isActive: layer.isActive ?? true,
        },
        create: {
          code,
          name: layer.name.trim(),
          orderIndex: layer.orderIndex,
          description: layer.description ?? null,
          isActive: layer.isActive ?? true,
        },
      });
      updated.push(saved);
    }

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "ConstructionLayer",
        entityId: "LAYER_CONFIG",
        action: "LAYERS_RECONFIGURE",
        newValue: updated.map((l) => ({
          code: l.code,
          name: l.name,
          orderIndex: l.orderIndex,
          isActive: l.isActive,
        })),
      },
      tx
    );

    return updated.sort((a, b) => a.orderIndex - b.orderIndex);
  });
}
