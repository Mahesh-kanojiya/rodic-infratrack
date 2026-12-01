import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { parseChainage } from "@/modules/chainage/chainage";
import { createRevisionRfi } from "@/modules/rfi/rfi.service";

const reviseSchema = z.object({
  startChainage: z.union([z.string(), z.number()]).optional(),
  endChainage: z.union([z.string(), z.number()]).optional(),
  workLocation: z.string().max(120).optional(),
  description: z.string().max(1000).optional(),
  submitImmediately: z.boolean().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(request);
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = reviseSchema.parse(body);

    const rfi = await createRevisionRfi(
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
        submitImmediately: parsed.submitImmediately,
      },
      actor
    );

    return NextResponse.json({ rfi }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
