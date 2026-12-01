import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { listCompanies } from "@/modules/users/users.service";

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const companies = await listCompanies();
    return NextResponse.json({ companies });
  } catch (error) {
    return handleApiError(error);
  }
}
