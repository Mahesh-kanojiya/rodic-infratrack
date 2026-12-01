import { ApprovalSegmentStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { AuthenticatedUser, assertPackageAccess } from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";
import { calculateUnionLength } from "@/modules/chainage/chainage";

export interface MonthlyPlanEntryInput {
  packageId: string;
  layerId: string;
  month: string; // YYYY-MM
  plannedKm: number;
}

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function upsertMonthlyPlans(
  entries: MonthlyPlanEntryInput[],
  actor: AuthenticatedUser
) {
  if (actor.role !== UserRole.PROJECT_MANAGER && actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError(
      "Only Project Managers or Admins can enter or upload monthly progress plans."
    );
  }

  if (entries.length === 0) {
    throw new ValidationError("At least one monthly plan entry is required.");
  }

  for (const e of entries) {
    if (!MONTH_REGEX.test(e.month)) {
      throw new ValidationError(
        `Invalid month format "${e.month}". Expected YYYY-MM (e.g. 2026-10).`
      );
    }
    if (e.plannedKm < 0 || Number.isNaN(e.plannedKm)) {
      throw new ValidationError("Planned kilometres must be a non-negative number.");
    }
    await assertPackageAccess(actor, e.packageId);
  }

  return prisma.$transaction(async (tx) => {
    const results = [];
    for (const e of entries) {
      const existing = await tx.monthlyProgressPlan.findUnique({
        where: {
          packageId_layerId_month: {
            packageId: e.packageId,
            layerId: e.layerId,
            month: e.month,
          },
        },
      });

      const saved = await tx.monthlyProgressPlan.upsert({
        where: {
          packageId_layerId_month: {
            packageId: e.packageId,
            layerId: e.layerId,
            month: e.month,
          },
        },
        update: {
          plannedKm: e.plannedKm,
          createdById: actor.id,
        },
        create: {
          packageId: e.packageId,
          layerId: e.layerId,
          month: e.month,
          plannedKm: e.plannedKm,
          createdById: actor.id,
        },
        include: {
          package: { select: { code: true, name: true } },
          layer: { select: { code: true, name: true, orderIndex: true } },
        },
      });

      await recordAuditLog(
        {
          userId: actor.id,
          userRole: actor.role,
          userEmail: actor.email,
          entityType: "MonthlyProgressPlan",
          entityId: saved.id,
          action: existing ? "MONTHLY_PLAN_UPDATE" : "MONTHLY_PLAN_CREATE",
          oldValue: existing ? { plannedKm: Number(existing.plannedKm) } : null,
          newValue: {
            packageCode: saved.package.code,
            layerName: saved.layer.name,
            month: saved.month,
            plannedKm: Number(saved.plannedKm),
          },
        },
        tx
      );

      results.push(saved);
    }
    return results;
  });
}

function toMonthKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export interface MonthlyAnalyticsPoint {
  month: string;
  plannedMonthlyKm: number;
  actualMonthlyKm: number;
  plannedCumulativeKm: number;
  actualCumulativeKm: number;
  varianceKm: number;
}

export interface LayerDelaySummary {
  layerId: string;
  layerCode: string;
  layerName: string;
  orderIndex: number;
  plannedToDateKm: number;
  actualKm: number;
  completionPercentage: number;
  delayedDays: number;
  status: "ON_TRACK" | "BEHIND_SCHEDULE" | "AHEAD";
}

export async function getPackagePlannedVsActualAnalytics(
  packageId: string,
  actor?: AuthenticatedUser,
  layerIdFilter?: string
) {
  if (actor) {
    await assertPackageAccess(actor, packageId);
  }

  const [pkg, layers, plans, activeSegments] = await Promise.all([
    prisma.package.findUnique({ where: { id: packageId } }),
    prisma.constructionLayer.findMany({
      where: { isActive: true },
      orderBy: { orderIndex: "asc" },
    }),
    prisma.monthlyProgressPlan.findMany({
      where: {
        packageId,
        ...(layerIdFilter ? { layerId: layerIdFilter } : {}),
      },
      include: {
        layer: { select: { id: true, code: true, name: true, orderIndex: true } },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: [{ month: "asc" }],
    }),
    prisma.approvalSegment.findMany({
      where: {
        packageId,
        status: ApprovalSegmentStatus.ACTIVE,
        rfi: { isAtRisk: false },
        ...(layerIdFilter ? { layerId: layerIdFilter } : {}),
      },
      include: {
        layer: { select: { id: true, code: true, name: true, orderIndex: true } },
      },
      orderBy: { approvedAt: "asc" },
    }),
  ]);

  if (!pkg) throw new NotFoundError("Road package not found.");

  const totalPkgKm = Number(((pkg.endChainage - pkg.startChainage) / 1000).toFixed(3));
  const currentMonth = toMonthKey(new Date());

  // Build ordered timeline of months from plans & actuals
  const monthSet = new Set<string>();
  for (const p of plans) monthSet.add(p.month);
  for (const s of activeSegments) monthSet.add(toMonthKey(s.approvedAt));
  if (monthSet.size === 0) monthSet.add(currentMonth);

  const sortedMonths = Array.from(monthSet).sort();

  let plannedCum = 0;
  let actualCum = 0;

  // Group monthly actual unique km per layer to avoid double counting
  const monthlySeries: MonthlyAnalyticsPoint[] = [];
  const intervalsUpToPrevMonthByLayer = new Map<
    string,
    Array<{ start: number; end: number }>
  >();

  for (const month of sortedMonths) {
    const plannedMonthlyKm = Number(
      plans
        .filter((p) => p.month === month)
        .reduce((sum, p) => sum + Number(p.plannedKm), 0)
        .toFixed(3)
    );
    plannedCum = Number((plannedCum + plannedMonthlyKm).toFixed(3));

    const monthSegments = activeSegments.filter(
      (s) => toMonthKey(s.approvedAt) === month
    );

    let monthIncrementalMetres = 0;
    const byLayer = new Map<string, Array<{ start: number; end: number }>>();
    for (const seg of monthSegments) {
      const list = byLayer.get(seg.layerId) ?? [];
      list.push({ start: seg.startChainage, end: seg.endChainage });
      byLayer.set(seg.layerId, list);
    }

    for (const [lid, newIvs] of byLayer.entries()) {
      const prevIvs = intervalsUpToPrevMonthByLayer.get(lid) ?? [];
      const prevLen = calculateUnionLength(prevIvs);
      const combined = [...prevIvs, ...newIvs];
      const newLen = calculateUnionLength(combined);
      monthIncrementalMetres += Math.max(0, newLen - prevLen);
      intervalsUpToPrevMonthByLayer.set(lid, combined);
    }

    const actualMonthlyKm = Number((monthIncrementalMetres / 1000).toFixed(3));
    actualCum = Number((actualCum + actualMonthlyKm).toFixed(3));

    monthlySeries.push({
      month,
      plannedMonthlyKm,
      actualMonthlyKm,
      plannedCumulativeKm: plannedCum,
      actualCumulativeKm: actualCum,
      varianceKm: Number((actualCum - plannedCum).toFixed(3)),
    });
  }

  // Compute layer-wise delayed days and comparison
  const now = new Date();
  const layerSummaries: LayerDelaySummary[] = [];
  for (const layer of layers) {
    if (layerIdFilter && layer.id !== layerIdFilter) continue;

    const layerPlans = plans.filter(
      (p) => p.layerId === layer.id && p.month <= currentMonth
    );
    const plannedToDateKm = Number(
      layerPlans.reduce((sum, p) => sum + Number(p.plannedKm), 0).toFixed(3)
    );

    const layerApprovedIvs = activeSegments
      .filter((s) => s.layerId === layer.id)
      .map((s) => ({ start: s.startChainage, end: s.endChainage }));
    const actualKm = Number((calculateUnionLength(layerApprovedIvs) / 1000).toFixed(3));

    const completionPercentage =
      totalPkgKm > 0 ? Number(((actualKm / totalPkgKm) * 100).toFixed(2)) : 0;

    // Estimate delayed days based on earliest unfulfilled planned month end
    let delayedDays = 0;
    if (actualKm < plannedToDateKm) {
      let runningPlanned = 0;
      for (const lp of layerPlans.sort((a, b) => a.month.localeCompare(b.month))) {
        runningPlanned += Number(lp.plannedKm);
        if (actualKm < runningPlanned) {
          const [yr, mo] = lp.month.split("-").map(Number);
          const monthEnd = new Date(Date.UTC(yr, mo, 0, 23, 59, 59));
          if (now > monthEnd) {
            delayedDays = Math.max(
              delayedDays,
              Math.floor((now.getTime() - monthEnd.getTime()) / (1000 * 60 * 60 * 24))
            );
          } else {
            // Current month partial schedule lag
            const dayOfMonth = now.getUTCDate();
            const ratio = plannedToDateKm > 0 ? (plannedToDateKm - actualKm) / plannedToDateKm : 0;
            delayedDays = Math.max(delayedDays, Math.round(dayOfMonth * ratio));
          }
          break;
        }
      }
    }

    const status =
      actualKm > plannedToDateKm
        ? "AHEAD"
        : delayedDays > 0
          ? "BEHIND_SCHEDULE"
          : "ON_TRACK";

    layerSummaries.push({
      layerId: layer.id,
      layerCode: layer.code,
      layerName: layer.name,
      orderIndex: layer.orderIndex,
      plannedToDateKm,
      actualKm,
      completionPercentage,
      delayedDays,
      status,
    });
  }

  return {
    package: {
      id: pkg.id,
      code: pkg.code,
      name: pkg.name,
      totalKm: totalPkgKm,
    },
    plans,
    monthlySeries,
    layerSummaries,
  };
}
