import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { createUser, listUsers } from "@/modules/users/users.service";

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(120),
  password: z.string().min(6).max(100),
  role: z.nativeEnum(UserRole),
  companyId: z.string().nullable().optional(),
});

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const users = await listUsers(actor);
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAuth(request);
    const body = await request.json();
    const parsed = createUserSchema.parse(body);
    const user = await createUser(parsed, actor);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
