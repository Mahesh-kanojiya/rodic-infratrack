import { Prisma } from "@prisma/client";
import { prisma, PrismaTx } from "@/lib/db";

export interface AuditLogInput {
  userId?: string | null;
  userRole: string;
  userEmail?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  oldValue?: unknown;
  newValue?: unknown;
  metadata?: unknown;
}

function toJsonValue(val: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
  if (val === undefined) return undefined;
  if (val === null) return Prisma.JsonNull;
  return JSON.parse(JSON.stringify(val)) as Prisma.InputJsonValue;
}

export async function recordAuditLog(
  input: AuditLogInput,
  tx?: PrismaTx
): Promise<void> {
  const db = tx ?? prisma;
  await db.auditLog.create({
    data: {
      userId: input.userId ?? null,
      userRole: input.userRole,
      userEmail: input.userEmail ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      oldValue: toJsonValue(input.oldValue),
      newValue: toJsonValue(input.newValue),
      metadata: toJsonValue(input.metadata),
    },
  });
}

export interface AuditQueryFilters {
  entityType?: string;
  entityId?: string;
  action?: string;
  userId?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export async function queryAuditLogs(filters: AuditQueryFilters) {
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
  const offset = Math.max(filters.offset ?? 0, 0);

  const where: Prisma.AuditLogWhereInput = {
    ...(filters.entityType ? { entityType: filters.entityType } : {}),
    ...(filters.entityId ? { entityId: filters.entityId } : {}),
    ...(filters.action ? { action: filters.action } : {}),
    ...(filters.userId ? { userId: filters.userId } : {}),
    ...(filters.search
      ? {
          OR: [
            { entityId: { contains: filters.search, mode: "insensitive" } },
            { action: { contains: filters.search, mode: "insensitive" } },
            { userEmail: { contains: filters.search, mode: "insensitive" } },
            { entityType: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { items, total, limit, offset };
}
