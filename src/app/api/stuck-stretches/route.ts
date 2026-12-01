import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { getStuckStretchesReport } from "@/modules/stuck-stretches/stuck-stretches.service";

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const packageId = searchParams.get("packageId") ?? undefined;
    const report = await getStuckStretchesReport(actor, packageId);
    return NextResponse.json(report);
  } catch (error) {
    return handleApiError(error);
  }
}
