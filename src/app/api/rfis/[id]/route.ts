import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { parseChainage } from "@/modules/chainage/chainage";
import { getRfiDetails, updateDraftRfi } from "@/modules/rfi/rfi.service";

const updateDraftSchema = z.object({
  startChainage: z.union([z.string(), z.number()]).optional(),
  endChainage: z.union([z.string(), z.number()]).optional(),
  workLocation: z.string().max(120).optional(),
  description: z.string().max(1000).optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const rfi = await getRfiDetails(id, actor);
    return NextResponse.json({ rfi });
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
    const parsed = updateDraftSchema.parse(body);

    const rfi = await updateDraftRfi(
      id,
      {
        startChainage:
          parsed.startChainage !== undefined
            ? parseChainage(parsed.startChainage)
            : undefined,
        endChainage:
          parsed.endChainage !== undefined
            ? parseChainage(parsed.endChainage)
            : undefined,
        workLocation: parsed.workLocation,
        description: parsed.description,
      },
      actor
    );

    return NextResponse.json({ rfi });
  } catch (error) {
    return handleApiError(error);
  }
}
