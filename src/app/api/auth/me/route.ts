import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";

export async function GET(request: Request) {
  try {
    const user = await requireAuth(request);
    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
