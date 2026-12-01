import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { parseChainage } from "@/modules/chainage/chainage";
import { createPackage, listPackages } from "@/modules/packages/packages.service";

const createPackageSchema = z.object({
  code: z.string().min(2).max(24),
  name: z.string().min(2).max(160),
  description: z.string().max(500).optional(),
  startChainage: z.union([z.string(), z.number()]),
  endChainage: z.union([z.string(), z.number()]),
});

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const packages = await listPackages(actor);
    return NextResponse.json({ packages });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAuth(request);
    const body = await request.json();
    const parsed = createPackageSchema.parse(body);
    const pkg = await createPackage(
      {
        code: parsed.code,
        name: parsed.name,
        description: parsed.description,
        startChainage: parseChainage(parsed.startChainage),
        endChainage: parseChainage(parsed.endChainage),
      },
      actor
    );
    return NextResponse.json({ package: pkg }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
