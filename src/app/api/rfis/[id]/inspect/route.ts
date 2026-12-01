import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { markRfiInspected } from "@/modules/inspections/inspection.service";

const inspectSchema = z.object({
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
    const body = await request.json().catch(() => ({}));
    const parsed = inspectSchema.parse(body);

    const rfi = await markRfiInspected(id, parsed, actor);
    return NextResponse.json({ rfi });
  } catch (error) {
    return handleApiError(error);
  }
}
