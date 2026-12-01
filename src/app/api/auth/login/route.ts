import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, UnauthorizedError } from "@/lib/errors";
import { verifyPassword } from "@/modules/auth/password";
import {
  createSessionTokenForUser,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.parse(body);

    const email = parsed.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      include: { company: { select: { name: true } } },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    const token = createSessionTokenForUser({
      id: user.id,
      role: user.role,
      email: user.email,
      companyId: user.companyId,
    });

    await recordAuditLog({
      userId: user.id,
      userRole: user.role,
      userEmail: user.email,
      entityType: "Session",
      entityId: user.id,
      action: "USER_LOGIN",
      newValue: { email: user.email, role: user.role },
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        companyId: user.companyId,
        companyName: user.company?.name ?? null,
      },
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
