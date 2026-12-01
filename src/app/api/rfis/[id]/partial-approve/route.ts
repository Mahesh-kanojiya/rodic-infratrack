import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { parseChainage } from "@/modules/chainage/chainage";
import { partialApproveRfi } from "@/modules/inspections/inspection.service";

const partialSchema = z.object({
  approvedSegments: z
    .array(
      z.object({
        startChainage: z.union([z.string(), z.number()]),
        endChainage: z.union([z.string(), z.number()]),
      })
    )
    .min(1),
  rejectedSegments: z
    .array(
      z.object({
        startChainage: z.union([z.string(), z.number()]),
        endChainage: z.union([z.string(), z.number()]),
        reason: z.string().min(3).max(500),
      })
    )
    .min(1),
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
    const parsed = partialSchema.parse(body);

    const result = await partialApproveRfi(
      id,
      {
        approvedSegments: parsed.approvedSegments.map((s) => ({
          startChainage: parseChainage(s.startChainage),
          endChainage: parseChainage(s.endChainage),
        })),
        rejectedSegments: parsed.rejectedSegments.map((s) => ({
          startChainage: parseChainage(s.startChainage),
          endChainage: parseChainage(s.endChainage),
          reason: s.reason,
        })),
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
