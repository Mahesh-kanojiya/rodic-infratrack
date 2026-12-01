import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { handleApiError } from "@/lib/errors";
import { requireAuth, requireRole } from "@/modules/auth/session";
import { queryAuditLogs } from "@/modules/audit/audit.service";

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    requireRole(actor, [UserRole.ADMIN]);

    const { searchParams } = new URL(request.url);
    const result = await queryAuditLogs({
      entityType: searchParams.get("entityType") ?? undefined,
      entityId: searchParams.get("entityId") ?? undefined,
      action: searchParams.get("action") ?? undefined,
      userId: searchParams.get("userId") ?? undefined,
      search: searchParams.get("search") ?? undefined,
      limit: searchParams.get("limit") ? Number(searchParams.get("limit")) : 50,
      offset: searchParams.get("offset") ? Number(searchParams.get("offset")) : 0,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
