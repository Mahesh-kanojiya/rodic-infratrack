import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { assignToPackage } from "@/modules/packages/packages.service";

const assignmentSchema = z.object({
  userId: z.string().optional(),
  companyId: z.string().optional(),
  role: z.nativeEnum(UserRole),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = assignmentSchema.parse(body);
    const assignment = await assignToPackage(id, parsed, actor);
    return NextResponse.json({ assignment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
