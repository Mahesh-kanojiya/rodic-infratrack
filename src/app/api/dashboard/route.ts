import { NextResponse } from "next/server";
import { RFIStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/errors";
import { getAccessiblePackageIds, requireAuth } from "@/modules/auth/session";
import { getAllAccessiblePackagesProgress } from "@/modules/progress/progress.service";
import { getStuckStretchesReport } from "@/modules/stuck-stretches/stuck-stretches.service";

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const accessibleIds = await getAccessiblePackageIds(actor);

    const rfiWhere = {
      ...(accessibleIds !== null ? { packageId: { in: accessibleIds } } : {}),
      ...(actor.role === UserRole.CONTRACTOR
        ? { companyId: actor.companyId ?? "__NONE__" }
        : {}),
    };

    const [packagesProgress, stuckReport, rfis, recentRfis, atRiskCount] = await Promise.all([
      getAllAccessiblePackagesProgress(actor, accessibleIds),
      getStuckStretchesReport(actor, undefined, accessibleIds),
      prisma.rFI.groupBy({
        by: ["status"],
        where: rfiWhere,
        _count: { _all: true },
      }),
      prisma.rFI.findMany({
        where: rfiWhere,
        include: {
          package: { select: { code: true, name: true } },
          layer: { select: { code: true, name: true } },
          company: { select: { name: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 8,
      }),
      prisma.rFI.count({
        where: { ...rfiWhere, isAtRisk: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {
      DRAFT: 0,
      SUBMITTED: 0,
      SCHEDULED: 0,
      INSPECTED: 0,
      APPROVED: 0,
      REJECTED: 0,
      PARTLY_APPROVED: 0,
    };
    let totalRfis = 0;
    for (const g of rfis) {
      statusCounts[g.status] = g._count._all;
      totalRfis += g._count._all;
    }

    const pendingInspectionCount =
      statusCounts[RFIStatus.SUBMITTED] +
      statusCounts[RFIStatus.SCHEDULED] +
      statusCounts[RFIStatus.INSPECTED];

    return NextResponse.json({
      kpis: {
        totalPackages: packagesProgress.length,
        totalRfis,
        pendingInspectionCount,
        approvedCount:
          statusCounts[RFIStatus.APPROVED] + statusCounts[RFIStatus.PARTLY_APPROVED],
        rejectedCount: statusCounts[RFIStatus.REJECTED],
        atRiskCount,
        stuckStretchesCount: stuckReport.summary.stuckStretchCount,
        overdueInspectionsCount: stuckReport.summary.delayedRfiCount,
      },
      statusCounts,
      packagesProgress,
      stuckSummary: stuckReport.summary,
      recentRfis,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
