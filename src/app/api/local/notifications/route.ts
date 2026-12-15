import { NextResponse } from "next/server";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import {
  localGetNotifications,
  localMarkNotificationsRead,
} from "@/lib/local-store";

export async function GET() {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }
  const user = await getLocalSessionUser();
  if (!user) {
    return NextResponse.json({
      authenticated: false,
      notifications: [],
      unreadCount: 0,
    });
  }
  const notifications = localGetNotifications(user.id);
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  return NextResponse.json({
    authenticated: true,
    notifications,
    unreadCount,
  });
}

export async function POST(request: Request) {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }
  const user = await getLocalSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => ({}))) as {
      notificationId?: string;
    };
    localMarkNotificationsRead(user.id, body.notificationId);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث الإشعارات." },
      { status: 400 }
    );
  }
}
