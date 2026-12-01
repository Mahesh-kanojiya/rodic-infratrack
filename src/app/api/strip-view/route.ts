import { NextResponse } from "next/server";
import { handleApiError, ValidationError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { getChainageStripView } from "@/modules/progress/progress.service";

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const packageId = searchParams.get("packageId");
    if (!packageId) {
      throw new ValidationError("packageId query parameter is required.");
    }

    const strip = await getChainageStripView(packageId, actor);
    return NextResponse.json(strip);
  } catch (error) {
    return handleApiError(error);
  }
}
