import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { updateUser } from "@/modules/users/users.service";

const updateUserSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  role: z.nativeEnum(UserRole).optional(),
  companyId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).max(100).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateUserSchema.parse(body);
    const user = await updateUser(id, parsed, actor);
    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
