import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import {
  listConstructionLayers,
  upsertConstructionLayers,
} from "@/modules/packages/packages.service";

const layersSchema = z.object({
  layers: z
    .array(
      z.object({
        id: z.string().optional(),
        code: z.string().min(2).max(30),
        name: z.string().min(2).max(60),
        orderIndex: z.number().int().min(1).max(50),
        description: z.string().max(300).optional(),
        isActive: z.boolean().optional(),
      })
    )
    .min(1),
});

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const layers = await listConstructionLayers();
    return NextResponse.json({ layers });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await requireAuth(request);
    const body = await request.json();
    const parsed = layersSchema.parse(body);
    const layers = await upsertConstructionLayers(parsed.layers, actor);
    return NextResponse.json({ layers });
  } catch (error) {
    return handleApiError(error);
  }
}
