import { NextResponse } from "next/server";
import { RFIStatus } from "@prisma/client";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import { parseChainage } from "@/modules/chainage/chainage";
import { createRfi, listRfis } from "@/modules/rfi/rfi.service";

const createRfiSchema = z.object({
  packageId: z.string().min(1),
  layerId: z.string().min(1),
  startChainage: z.union([z.string(), z.number()]),
  endChainage: z.union([z.string(), z.number()]),
  workLocation: z.string().max(120).optional(),
  description: z.string().max(1000).optional(),
  submitImmediately: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") as RFIStatus | null;

    const rfis = await listRfis(actor, {
      packageId: searchParams.get("packageId") ?? undefined,
      layerId: searchParams.get("layerId") ?? undefined,
      status: statusParam ?? undefined,
      atRiskOnly: searchParams.get("atRisk") === "true",
      search: searchParams.get("search") ?? undefined,
    });

    return NextResponse.json({ rfis });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAuth(request);
    const body = await request.json();
    const parsed = createRfiSchema.parse(body);

    const rfi = await createRfi(
      {
        packageId: parsed.packageId,
        layerId: parsed.layerId,
        startChainage: parseChainage(parsed.startChainage),
        endChainage: parseChainage(parsed.endChainage),
        workLocation: parsed.workLocation,
        description: parsed.description,
        submitImmediately: parsed.submitImmediately ?? false,
      },
      actor
    );

    return NextResponse.json({ rfi }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
