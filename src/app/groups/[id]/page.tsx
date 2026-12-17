import { cache } from "react";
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
  GroupJoinRequestWithProfile,
  GroupMemberWithProfile,
  GroupMySubmittedRating,
  GroupReceivedRating,
  JoinRequestStatus,
  PrayerTime,
  RobaeyaGroup,
} from "@/types/database";

interface GroupPageProps {
  params: Promise<{ id: string }>;
}

const getSupabaseGroupById = cache(async (id: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("groups")
    .select(
      "id, creator_id, event_date, prayer_time, mosque_name, mosque_address, mosque_osm_id, mosque_lat, mosque_lng, max_members, visibility, join_mode, invite_code, description, status, created_at"
    )
    .eq("id", id)
    .maybeSingle();
  return (data as RobaeyaGroup | null) ?? null;
});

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
        alternates: { canonical: `/groups/${id}` },
        openGraph: { title: `رباعية — ${g.mosque_name}`, description: desc },
      };
    }

    const data = await getSupabaseGroupById(id);
    if (!data || data.visibility !== "public") return { title: "مجموعة رباعية" };
    const desc = `${formatArabicShortDate(data.event_date)} • ${formatPrayerTime(
      data.prayer_time as PrayerTime
    )}`;
    return {
      title: data.mosque_name,
      description: desc,
      alternates: { canonical: `/groups/${id}` },
      openGraph: {
        title: `رباعية — ${data.mosque_name}`,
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
          pendingRequests={detail.pendingRequests}
          myJoinRequestStatus={detail.myJoinRequestStatus}
          mySubmittedRatings={detail.mySubmittedRatings}
          receivedRatings={detail.receivedRatings}
          currentUserId={localUser?.id ?? null}
          currentUserName={localUser?.full_name ?? "مستخدم رباعية"}
          userActiveGroups={userActiveGroups}
        />
      </div>
    );
  }

  const supabase = await createClient();

  const [
    {
      data: { user },
    },
    group,
  ] = await Promise.all([supabase.auth.getUser(), getSupabaseGroupById(id)]);

  if (!group) {
    notFound();
  }

  // Only embed `profiles` for authenticated users (anon has no SELECT on public.profiles
  // and only needs member count — never serialize raw member UUIDs to unauthenticated guests)
  let members: GroupMemberWithProfile[] = [];
  if (user) {
    const { data: memberRows } = await supabase
      .from("group_members")
      .select(
        "group_id, user_id, role, joined_at, profile:profiles(id, full_name, completed_count, rating_sum, rating_count, avatar_url)"
      )
      .eq("group_id", id)
      .order("joined_at", { ascending: true });

    members = (memberRows ?? []).map((row) => {
      const rawProfile = Array.isArray(row.profile)
        ? (row.profile[0] ?? null)
        : (row.profile ?? null);
      return {
        group_id: row.group_id as string,
        user_id: row.user_id as string,
        role: row.role as "creator" | "member",
        joined_at: row.joined_at as string,
        profile: rawProfile
          ? {
              id: rawProfile.id as string,
              full_name: rawProfile.full_name as string,
              completed_count: Number(rawProfile.completed_count ?? 0),
              rating_sum: Number(rawProfile.rating_sum ?? 0),
              rating_count: Number(rawProfile.rating_count ?? 0),
              phone: null as string | null,
              avatar_url: (rawProfile.avatar_url as string | null) ?? null,
            }
          : null,
      };
    });
  } else {
    const { count: anonMemberCount } = await supabase
      .from("group_members")
      .select("user_id", { count: "exact", head: true })
      .eq("group_id", id);

    const total = Math.max(0, Math.min(group.max_members, anonMemberCount ?? 0));
    members = Array.from({ length: total }, (_, idx) => ({
      group_id: id,
      user_id: `anon-member-${idx + 1}`,
      role: idx === 0 ? "creator" : "member",
      joined_at: "",
      profile: null,
    }));
  }

  const isMember = Boolean(
    user && members.some((row) => row.user_id === user.id)
  );

  const currentMember = user
    ? members.find((m) => m.user_id === user.id)
    : undefined;

  let initialComments: GroupCommentWithProfile[] = [];
  let pendingRequests: GroupJoinRequestWithProfile[] = [];
  let myJoinRequestStatus: JoinRequestStatus | null = null;
  const mySubmittedRatings: GroupMySubmittedRating[] = [];
  const receivedRatings: GroupReceivedRating[] = [];
  let userActiveGroups: { id: string; event_date: string }[] = [];
  const currentUserName = currentMember?.profile?.full_name ?? "مستخدم رباعية";
  const isCreator = Boolean(user && group.creator_id === user.id);

  if (user) {
    const isActivePublicApproval =
      group.status === "active" &&
      group.visibility === "public" &&
      group.join_mode === "approval";

    const [
      commentsRes,
      activeRes,
      creatorReqRes,
      myReqRes,
      ratingsRes,
      phonesRes,
    ] = await Promise.all([
      isMember
        ? supabase
            .from("group_comments")
            .select(
              "id, group_id, user_id, body, created_at, profile:profiles(id, full_name, avatar_url)"
            )
            .eq("group_id", id)
            .order("created_at", { ascending: true })
            .limit(100)
        : Promise.resolve({ data: null }),
      !isMember && group.status === "active"
        ? supabase.rpc("get_my_active_groups")
        : Promise.resolve({ data: null }),
      isCreator && isActivePublicApproval
        ? supabase
            .from("group_join_requests")
            .select(
              "id, group_id, user_id, status, created_at, profile:profiles(id, full_name, completed_count, avatar_url)"
            )
            .eq("group_id", id)
            .eq("status", "pending")
            .order("created_at", { ascending: true })
            .limit(30)
        : Promise.resolve({ data: null }),
      !isMember && isActivePublicApproval
        ? supabase
            .from("group_join_requests")
            .select("status")
            .eq("group_id", id)
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      isMember && group.status === "completed" && group.visibility !== "solo"
        ? supabase.rpc("get_group_my_ratings", { p_group_id: id })
        : Promise.resolve({ data: null }),
      isMember && group.visibility !== "solo" && members.length > 1
        ? supabase.rpc("get_group_member_phones", { p_group_id: id })
        : Promise.resolve({ data: null }),
    ]);

    if (phonesRes.data && Array.isArray(phonesRes.data)) {
      const phoneMap = new Map(
        (phonesRes.data as { user_id: string; phone: string }[]).map((r) => [
          r.user_id,
          r.phone,
        ])
      );
      for (const m of members) {
        if (m.profile) {
          m.profile.phone = phoneMap.get(m.user_id) ?? null;
        }
      }
    }

    if (ratingsRes.data && Array.isArray(ratingsRes.data)) {
      for (const row of ratingsRes.data as {
        id: string;
        direction: string;
        ratee_id: string;
        rating: number;
        is_anonymous: boolean;
        rater_name: string | null;
        created_at: string;
      }[]) {
        if (row.direction === "submitted") {
          mySubmittedRatings.push({
            ratee_id: row.ratee_id,
            rating: Number(row.rating),
            is_anonymous: Boolean(row.is_anonymous),
            created_at: row.created_at,
          });
        } else if (row.direction === "received") {
          receivedRatings.push({
            id: row.id,
            rating: Number(row.rating),
            is_anonymous: Boolean(row.is_anonymous),
            rater_name: row.rater_name,
            created_at: row.created_at,
          });
        }
      }
    }

    if (commentsRes.data) {
      initialComments = commentsRes.data.map((row) => ({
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

    if (creatorReqRes.data) {
      pendingRequests = creatorReqRes.data.map((row) => ({
        id: row.id as string,
        group_id: row.group_id as string,
        user_id: row.user_id as string,
        status: row.status as JoinRequestStatus,
        created_at: row.created_at as string,
        profile: Array.isArray(row.profile)
          ? (row.profile[0] ?? null)
          : (row.profile ?? null),
      }));
    }

    if (myReqRes.data?.status) {
      myJoinRequestStatus = myReqRes.data.status as JoinRequestStatus;
    }

    userActiveGroups = (
      (activeRes.data as ActiveGroupSummary[] | null) ?? []
    ).map((g) => ({ id: g.id, event_date: g.event_date }));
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
        group={isMember ? group : { ...group, invite_code: null }}
        members={members}
        initialComments={initialComments}
        pendingRequests={pendingRequests}
        myJoinRequestStatus={myJoinRequestStatus}
        mySubmittedRatings={mySubmittedRatings}
        receivedRatings={receivedRatings}
        currentUserId={user?.id ?? null}
        currentUserName={currentUserName}
        userActiveGroups={userActiveGroups}
      />
    </div>
  );
}
