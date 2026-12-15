import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import {
  localGetActiveGroups,
  localGetGroupDetail,
} from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import { GroupDetailClient } from "@/components/groups/GroupDetailClient";
import { formatArabicShortDate, formatPrayerTime } from "@/lib/format";
import type {
  ActiveGroupSummary,
  GroupCommentWithProfile,
  GroupMemberWithProfile,
  PrayerTime,
  RobaeyaGroup,
} from "@/types/database";

interface GroupPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: GroupPageProps): Promise<Metadata> {
  const { id } = await params;

  try {
    if (IS_LOCAL_MODE) {
      const detail = localGetGroupDetail(id, null);
      if (!detail || detail.group.visibility !== "public") {
        return { title: "مجموعة رباعية" };
      }
      const g = detail.group;
      const desc = `${formatArabicShortDate(g.event_date)} • ${formatPrayerTime(g.prayer_time)}`;
      return {
        title: g.mosque_name,
        description: desc,
        openGraph: { title: `رباعية — ${g.mosque_name}`, description: desc },
      };
    }

    const supabase = await createClient();
    const { data } = await supabase
      .from("groups")
      .select("mosque_name, event_date, prayer_time, visibility")
      .eq("id", id)
      .eq("visibility", "public")
      .maybeSingle();

    if (!data) return { title: "مجموعة رباعية" };
    const desc = `${formatArabicShortDate(data.event_date as string)} • ${formatPrayerTime(
      data.prayer_time as PrayerTime
    )}`;
    return {
      title: data.mosque_name as string,
      description: desc,
      openGraph: {
        title: `رباعية — ${data.mosque_name as string}`,
        description: desc,
      },
    };
  } catch {
    return { title: "مجموعة رباعية" };
  }
}

export default async function GroupDetailPage({ params }: GroupPageProps) {
  const { id } = await params;

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    const detail = localGetGroupDetail(id, localUser?.id ?? null);
    if (!detail) notFound();

    const userActiveGroups = localGetActiveGroups(localUser?.id ?? null).map(
      (g) => ({ id: g.id, event_date: g.event_date })
    );

    return (
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 md:py-8">
        <Link
          href="/groups"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-stone-600 transition hover:text-emerald-800"
        >
          <ArrowRight className="h-4 w-4" />
          <span>العودة للمجموعات القريبة</span>
        </Link>

        <GroupDetailClient
          group={detail.group}
          members={detail.members}
          initialComments={detail.comments}
          currentUserId={localUser?.id ?? null}
          currentUserName={localUser?.full_name ?? "مستخدم رباعية"}
          userActiveGroups={userActiveGroups}
        />
      </div>
    );
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: groupRow, error: groupError } = await supabase
    .from("groups")
    .select(
      "id, creator_id, event_date, prayer_time, mosque_name, mosque_address, mosque_osm_id, mosque_lat, mosque_lng, max_members, visibility, invite_code, description, status, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (groupError || !groupRow) {
    notFound();
  }

  const group = groupRow as RobaeyaGroup;

  const { data: memberRows } = await supabase
    .from("group_members")
    .select(
      "group_id, user_id, role, joined_at, profile:profiles(id, full_name, completed_count, avatar_url)"
    )
    .eq("group_id", id)
    .order("joined_at", { ascending: true });

  const members: GroupMemberWithProfile[] = (memberRows ?? []).map((row) => ({
    group_id: row.group_id as string,
    user_id: row.user_id as string,
    role: row.role as "creator" | "member",
    joined_at: row.joined_at as string,
    profile: Array.isArray(row.profile)
      ? (row.profile[0] ?? null)
      : (row.profile ?? null),
  }));

  const isMember = Boolean(user && members.some((m) => m.user_id === user.id));

  let initialComments: GroupCommentWithProfile[] = [];
  if (isMember) {
    const { data: commentRows } = await supabase
      .from("group_comments")
      .select(
        "id, group_id, user_id, body, created_at, profile:profiles(id, full_name, avatar_url)"
      )
      .eq("group_id", id)
      .order("created_at", { ascending: true });

    initialComments = (commentRows ?? []).map((row) => ({
      id: row.id as string,
      group_id: row.group_id as string,
      user_id: row.user_id as string,
      body: row.body as string,
      created_at: row.created_at as string,
      profile: Array.isArray(row.profile)
        ? (row.profile[0] ?? null)
        : (row.profile ?? null),
    }));
  }

  let userActiveGroups: { id: string; event_date: string }[] = [];
  let currentUserName = "مستخدم رباعية";

  if (user) {
    const [{ data: activeData }, { data: profile }] = await Promise.all([
      supabase.rpc("get_my_active_groups"),
      supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle(),
    ]);
    userActiveGroups = (
      (activeData as ActiveGroupSummary[] | null) ?? []
    ).map((g) => ({ id: g.id, event_date: g.event_date }));
    currentUserName = profile?.full_name ?? currentUserName;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 md:py-8">
      <Link
        href="/groups"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-stone-600 transition hover:text-emerald-800"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة للمجموعات القريبة</span>
      </Link>

      <GroupDetailClient
        group={group}
        members={members}
        initialComments={initialComments}
        currentUserId={user?.id ?? null}
        currentUserName={currentUserName}
        userActiveGroups={userActiveGroups}
      />
    </div>
  );
}
