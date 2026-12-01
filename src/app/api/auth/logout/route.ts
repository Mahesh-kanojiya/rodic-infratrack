import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser(request);

    if (user) {
      await recordAuditLog({
        userId: user.id,
        userRole: user.role,
        userEmail: user.email,
        entityType: "Session",
        entityId: user.id,
        action: "USER_LOGOUT",
      });
    }

    const response = NextResponse.json({ success: true });
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
