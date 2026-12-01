import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { handleApiError, ForbiddenError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { seedDatabase } from "@/modules/seed/seed.service";

export async function POST(request: Request) {
  try {
    const actor = await requireAuth(request);
    if (actor.role !== UserRole.ADMIN && process.env.ALLOW_DEMO_RESET !== "true") {
      throw new ForbiddenError("Only Admins can reset the demo dataset.");
    }

    const result = await seedDatabase({ reset: true });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
