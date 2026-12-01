import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { rejectFullRfi } from "@/modules/inspections/inspection.service";

const rejectSchema = z.object({
  reason: z.string().min(3).max(1000),
  notes: z.string().max(1000).optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = rejectSchema.parse(body);

    const result = await rejectFullRfi(id, parsed, actor);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
