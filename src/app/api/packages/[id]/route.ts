import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { parseChainage } from "@/modules/chainage/chainage";
import { getPackageById, updatePackage } from "@/modules/packages/packages.service";

const updatePackageSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  description: z.string().max(500).optional(),
  startChainage: z.union([z.string(), z.number()]).optional(),
  endChainage: z.union([z.string(), z.number()]).optional(),
  isActive: z.boolean().optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const pkg = await getPackageById(id, actor);
    return NextResponse.json({ package: pkg });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updatePackageSchema.parse(body);
    const pkg = await updatePackage(
      id,
      {
        name: parsed.name,
        description: parsed.description,
        startChainage:
          parsed.startChainage !== undefined
            ? parseChainage(parsed.startChainage)
            : undefined,
        endChainage:
          parsed.endChainage !== undefined
            ? parseChainage(parsed.endChainage)
            : undefined,
        isActive: parsed.isActive,
      },
      actor
    );
    return NextResponse.json({ package: pkg });
  } catch (error) {
    return handleApiError(error);
  }
}
