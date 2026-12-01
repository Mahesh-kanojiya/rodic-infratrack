import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { scheduleInspection } from "@/modules/inspections/inspection.service";

const scheduleSchema = z.object({
  scheduledDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), {
    message: "Invalid scheduledDate ISO string",
  }),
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
    const parsed = scheduleSchema.parse(body);

    const result = await scheduleInspection(
      id,
      {
        scheduledDate: new Date(parsed.scheduledDate),
        notes: parsed.notes,
        expectedVersion: parsed.expectedVersion,
      },
      actor
    );

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
