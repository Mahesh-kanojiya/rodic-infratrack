import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { requireAuth } from "@/modules/auth/session";
import {
  getUserNotifications,
  markAllNotificationsRead,
} from "@/modules/notifications/notifications.service";

export async function GET(request: Request) {
  try {
    const actor = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const unreadOnly = searchParams.get("unreadOnly") === "true";
    const data = await getUserNotifications(actor.id, unreadOnly);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireAuth(request);
    await markAllNotificationsRead(actor.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
