import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { AuthenticatedUser } from "@/modules/auth/session";
import { hashPassword } from "@/modules/auth/password";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function listUsers(actor: AuthenticatedUser) {
  if (actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only Admins can view all users.");
  }

  return prisma.user.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      companyId: true,
      company: { select: { id: true, code: true, name: true } },
      createdAt: true,
      packageAssignments: {
        select: {
          package: { select: { id: true, code: true, name: true } },
        },
      },
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}

export async function listCompanies() {
  return prisma.company.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });
}

export async function createUser(
  input: {
    email: string;
    name: string;
    password: string;
    role: UserRole;
    companyId?: string | null;
  },
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only Admins can create users.");
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (existing) {
    throw new ConflictError(`A user with email "${normalizedEmail}" already exists.`);
  }

  if (input.role === UserRole.CONTRACTOR && !input.companyId) {
    throw new ValidationError("Contractor users must be assigned to a company.");
  }

  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: normalizedEmail,
        name: input.name.trim(),
        passwordHash,
        role: input.role,
        companyId: input.companyId ?? null,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        companyId: true,
        company: { select: { id: true, code: true, name: true } },
        createdAt: true,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "User",
        entityId: user.id,
        action: "USER_CREATE",
        newValue: {
          email: user.email,
          name: user.name,
          role: user.role,
          companyId: user.companyId,
        },
      },
      tx
    );

    return user;
  });
}

export async function updateUser(
  userId: string,
  input: {
    name?: string;
    role?: UserRole;
    companyId?: string | null;
    isActive?: boolean;
    password?: string;
  },
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Only Admins can update users.");
  }

  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) throw new NotFoundError("User not found.");

  if (userId === actor.id && input.isActive === false) {
    throw new ValidationError("You cannot deactivate your own admin account.");
  }

  const passwordHash = input.password
    ? await hashPassword(input.password)
    : undefined;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        name: input.name?.trim(),
        role: input.role,
        companyId:
          input.companyId !== undefined ? input.companyId : existing.companyId,
        isActive: input.isActive,
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        companyId: true,
        company: { select: { id: true, code: true, name: true } },
        createdAt: true,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        userRole: actor.role,
        userEmail: actor.email,
        entityType: "User",
        entityId: userId,
        action: "USER_UPDATE",
        oldValue: {
          name: existing.name,
          role: existing.role,
          isActive: existing.isActive,
          companyId: existing.companyId,
        },
        newValue: {
          name: updated.name,
          role: updated.role,
          isActive: updated.isActive,
          companyId: updated.companyId,
        },
      },
      tx
    );

    return updated;
  });
}
