import { NotificationType, UserRole } from "@prisma/client";
import { prisma, PrismaTx } from "@/lib/db";

export interface CreateNotificationInput {
  userId: string;
  title: string;
  message: string;
  type?: NotificationType;
  entityType?: string;
  entityId?: string;
}

export async function createNotification(
  input: CreateNotificationInput,
  tx?: PrismaTx
) {
  const db = tx ?? prisma;
  return db.notification.create({
    data: {
      userId: input.userId,
      title: input.title,
      message: input.message,
      type: input.type ?? NotificationType.INFO,
      entityType: input.entityType,
      entityId: input.entityId,
    },
  });
}

export async function notifyPackageUsers(
  params: {
    packageId: string;
    roles: UserRole[];
    companyId?: string;
    title: string;
    message: string;
    type?: NotificationType;
    entityType?: string;
    entityId?: string;
    excludeUserId?: string;
  },
  tx?: PrismaTx
) {
  const db = tx ?? prisma;

  const assignments = await db.packageAssignment.findMany({
    where: {
      packageId: params.packageId,
      role: { in: params.roles },
    },
    select: { userId: true, companyId: true },
  });

  const userIds = new Set<string>();
  for (const a of assignments) {
    if (a.userId && a.userId !== params.excludeUserId) {
      userIds.add(a.userId);
    }
    if (a.companyId && (!params.companyId || a.companyId === params.companyId)) {
      const companyUsers = await db.user.findMany({
        where: { companyId: a.companyId, isActive: true },
        select: { id: true },
      });
      for (const cu of companyUsers) {
        if (cu.id !== params.excludeUserId) userIds.add(cu.id);
      }
    }
  }

  if (userIds.size === 0) return;

  await db.notification.createMany({
    data: Array.from(userIds).map((uid) => ({
      userId: uid,
      title: params.title,
      message: params.message,
      type: params.type ?? NotificationType.INFO,
      entityType: params.entityType,
      entityId: params.entityId,
    })),
  });
}

export async function getUserNotifications(userId: string, unreadOnly = false) {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { isRead: false } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.notification.count({
      where: { userId, isRead: false },
    }),
  ]);

  return { items, unreadCount };
}

export async function markNotificationRead(userId: string, notificationId: string) {
  return prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true },
  });
}

export async function markAllNotificationsRead(userId: string) {
  return prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
}
