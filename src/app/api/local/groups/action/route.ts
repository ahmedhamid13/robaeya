import { NextResponse } from "next/server";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import {
  localAddComment,
  localCompleteGroup,
  localDeleteComment,
  localGetGroupDetail,
  localJoinGroup,
  localLeaveOrCancelGroup,
  localUpdateGroup,
} from "@/lib/local-store";
import type { GroupVisibility, PrayerTime } from "@/types/database";

export async function GET(request: Request) {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }
  const user = await getLocalSessionUser();
  const { searchParams } = new URL(request.url);
  const groupId = searchParams.get("groupId") ?? "";
  const detail = localGetGroupDetail(groupId, user?.id ?? null);
  return NextResponse.json({ comments: detail?.comments ?? [] });
}

export async function POST(request: Request) {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }

  const user = await getLocalSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "يجب تسجيل الدخول أولاً." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      action:
        | "join"
        | "leaveOrCancel"
        | "completeGroup"
        | "updateGroup"
        | "addComment"
        | "deleteComment";
      groupId?: string | null;
      inviteCode?: string | null;
      commentBody?: string;
      commentId?: string;
      event_date?: string;
      prayer_time?: PrayerTime;
      max_members?: number;
      visibility?: GroupVisibility;
      description?: string | null;
    };

    if (body.action === "updateGroup" && body.groupId) {
      const group = localUpdateGroup(user.id, body.groupId, {
        prayer_time: body.prayer_time ?? "dhuhr",
        max_members: Number(body.max_members ?? 5),
        visibility: body.visibility ?? "public",
        description: body.description ?? null,
      });
      return NextResponse.json({ group });
    }

    if (body.action === "join") {
      const groupId = localJoinGroup(user.id, {
        groupId: body.groupId,
        inviteCode: body.inviteCode,
      });
      return NextResponse.json({ groupId });
    }

    if (body.action === "completeGroup" && body.groupId) {
      const updatedMembers = localCompleteGroup(user.id, body.groupId);
      return NextResponse.json({ updatedMembers });
    }

    if (body.action === "leaveOrCancel" && body.groupId) {
      const result = localLeaveOrCancelGroup(user.id, body.groupId);
      return NextResponse.json({ result });
    }

    if (body.action === "addComment" && body.groupId) {
      const comment = localAddComment(
        user.id,
        body.groupId,
        body.commentBody ?? ""
      );
      return NextResponse.json({ comment });
    }

    if (body.action === "deleteComment" && body.commentId) {
      localDeleteComment(user.id, body.commentId);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "إجراء غير صالح." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "حدث خطأ غير متوقع." },
      { status: 400 }
    );
  }
}
