import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { revokeApprovalSegment } from "@/modules/inspections/inspection.service";

const revokeSchema = z.object({
  reason: z.string().min(5).max(1000),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = revokeSchema.parse(body);

    const result = await revokeApprovalSegment(id, parsed.reason, actor);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
