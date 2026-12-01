import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, ValidationError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import {
  getPackagePlannedVsActualAnalytics,
  upsertMonthlyPlans,
} from "@/modules/planning/planning.service";

const upsertPlanSchema = z.object({
  entries: z
    .array(
      z.object({
        packageId: z.string().min(1),
        layerId: z.string().min(1),
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
        plannedKm: z.number().min(0).max(500),
      })
    )
    .min(1),
});

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const packageId = searchParams.get("packageId");
    const layerId = searchParams.get("layerId") ?? undefined;

    if (!packageId) {
      throw new ValidationError("packageId query parameter is required.");
    }

    const analytics = await getPackagePlannedVsActualAnalytics(
      packageId,
      actor,
      layerId
    );
    return NextResponse.json(analytics);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAuth(request);
    const body = await request.json();
    const parsed = upsertPlanSchema.parse(body);

    const plans = await upsertMonthlyPlans(parsed.entries, actor);
    return NextResponse.json({ plans }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
