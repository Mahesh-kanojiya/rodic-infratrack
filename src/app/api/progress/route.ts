import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import {
  getAllAccessiblePackagesProgress,
  getPackageProgress,
} from "@/modules/progress/progress.service";

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const packageId = searchParams.get("packageId");

    if (packageId) {
      const progress = await getPackageProgress(packageId, actor);
      return NextResponse.json({ packages: [progress] });
    }

    const packages = await getAllAccessiblePackagesProgress(actor);
    return NextResponse.json({ packages });
  } catch (error) {
    return handleApiError(error);
  }
}
