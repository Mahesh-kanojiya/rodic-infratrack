import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { submitRfi } from "@/modules/rfi/rfi.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const rfi = await submitRfi(id, actor);
    return NextResponse.json({ rfi });
  } catch (error) {
    return handleApiError(error);
  }
}
