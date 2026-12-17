import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Calendar,
  Clock,
  Compass,
  Crown,
  Globe,
  Hourglass,
  Lock,
  PlusCircle,
  User,
  Users,
} from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import {
  localGetActiveGroups,
  localGetMyPendingJoinRequests,
} from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import type { ActiveGroupSummary, MyJoinRequestItem, PrayerTime } from "@/types/database";
import {
  formatArabicDate,
  formatPrayerTime,
  getGroupLifecycleInfo,
  isGroupOpenForJoining,
} from "@/lib/format";

export const metadata: Metadata = {
  title: "رباعياتي النشطة",
  robots: { index: false, follow: false },
};

export default async function MyGroupPage() {
  let activeGroups: ActiveGroupSummary[] = [];
  let pendingRequests: MyJoinRequestItem[] = [];

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    if (!localUser) redirect("/login?next=/my-group");
    activeGroups = localGetActiveGroups(localUser.id);
    pendingRequests = localGetMyPendingJoinRequests(localUser.id);
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login?next=/my-group");
    const [{ data }, { data: reqRows }] = await Promise.all([
      supabase.rpc("get_my_active_groups"),
      supabase
        .from("group_join_requests")
        .select(
          "id, group_id, status, created_at, group:groups(id, mosque_name, mosque_address, event_date, prayer_time, status)"
        )
        .eq("user_id", user.id)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(30),
    ]);
    activeGroups = ((data as ActiveGroupSummary[] | null) ?? []).map((g) => ({
      ...g,
      member_count: Number(g.member_count),
    }));
    pendingRequests = (reqRows ?? [])
      .map((r) => {
        const g = Array.isArray(r.group) ? r.group[0] : r.group;
        return {
          id: r.id as string,
          group_id: r.group_id as string,
          status: r.status as MyJoinRequestItem["status"],
          created_at: r.created_at as string,
          group: g
            ? {
                id: g.id as string,
                mosque_name: g.mosque_name as string,
                mosque_address: (g.mosque_address as string | null) ?? null,
                event_date: g.event_date as string,
                prayer_time: g.prayer_time as PrayerTime,
                status: g.status as "active" | "completed" | "cancelled",
              }
            : null,
        };
      })
      .filter(
        (r) =>
          r.group &&
          isGroupOpenForJoining(
            r.group.event_date,
            r.group.prayer_time,
            r.group.status
          )
      );
  }

  const upcomingCount = activeGroups.filter(
    (g) => getGroupLifecycleInfo(g.event_date, g.prayer_time, "active").phase === "upcoming"
  ).length;
  const awaitingClosureCount = activeGroups.length - upcomingCount;

  return (
    <div className="mx-auto max-w-4xl space-y-7 px-4 py-8 sm:px-6 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-emerald-950 sm:text-3xl">
              رباعياتي النشطة ({upcomingCount} / 3)
            </h1>
            {awaitingClosureCount > 0 && (
              <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                +{awaitingClosureCount} بانتظار الإغلاق
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-stone-500">
            يمكنك تسجيل رباعية واحدة في كل يوم (فردية أو ضمن مجموعة)، بحد أقصى ٣ رباعيات نشطة في أيام مختلفة
          </p>
        </div>

        {activeGroups.length > 0 && upcomingCount < 3 && (
          <Link
            href="/groups/new"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
          >
            <PlusCircle className="h-4 w-4" />
            <span>إنشاء رباعية ليوم آخر</span>
          </Link>
        )}
      </div>

      {activeGroups.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-stone-200/90 bg-white px-6 py-12 text-center shadow-xs">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
            <Users className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-emerald-950">
            ليس لديك رباعيات نشطة حالياً
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-stone-500">
            يمكنك البحث عن أقرب مجموعة مفتوحة للانضمام إليها، أو إنشاء مجموعة جديدة أو رباعية فردية خاصة بك ليوم محدد.
          </p>

          <div className="mt-6 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href="/groups"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900"
            >
              <Compass className="h-4 w-4" />
              <span>المجموعات القريبة</span>
            </Link>
            <Link
              href="/groups/new"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-emerald-800/20 bg-emerald-50 px-5 py-2.5 text-sm font-bold text-emerald-900 transition hover:bg-emerald-100"
            >
              <PlusCircle className="h-4 w-4" />
              <span>إنشاء مجموعة</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeGroups.map((g) => {
            const lifecycle = getGroupLifecycleInfo(
              g.event_date,
              g.prayer_time,
              "active"
            );
            const isAwaitingClose = lifecycle.phase === "awaiting_close";
            return (
            <Link
              key={g.id}
              href={`/groups/${g.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
            >
              <div className="space-y-3">
                {isAwaitingClose && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-extrabold text-amber-900">
                    <Hourglass aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span suppressHydrationWarning>
                      بانتظار الإغلاق (متبقي {lifecycle.hoursRemainingToClose} ساعة)
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                    <Clock className="h-3 w-3" />
                    <span>{formatPrayerTime(g.prayer_time)}</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    {g.visibility === "solo" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        <User className="h-3 w-3" />
                        <span>فردية</span>
                      </span>
                    ) : (
                      <>
                        {g.role === "creator" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                            <Crown className="h-3 w-3" />
                            <span>منشئ</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold text-stone-700">
                          {g.visibility === "private" ? (
                            <>
                              <Lock className="h-3 w-3 text-amber-600" />
                              <span>مقفولة</span>
                            </>
                          ) : (
                            <>
                              <Globe className="h-3 w-3 text-emerald-700" />
                              <span>مفتوحة</span>
                            </>
                          )}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div>
                  <h2 className="text-base font-extrabold text-emerald-950 group-hover:text-emerald-800">
                    {g.mosque_name}
                  </h2>
                  {g.mosque_address && (
                    <p className="mt-0.5 line-clamp-1 text-xs text-stone-500">
                      {g.mosque_address}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-600">
                  <Calendar className="h-3.5 w-3.5 text-emerald-700" />
                  <span>{formatArabicDate(g.event_date)}</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                {g.visibility === "solo" ? (
                  <span className="flex items-center gap-1.5 text-xs font-bold text-stone-600">
                    <User className="h-4 w-4 text-amber-600" />
                    <span>رباعية فردية خاصة بك</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs font-bold text-stone-700">
                    <Users className="h-4 w-4 text-emerald-700" />
                    <span>
                      {g.member_count} / {g.max_members} أفراد
                    </span>
                  </span>
                )}
                <span className="text-xs font-bold text-emerald-800">
                  {g.visibility === "solo"
                    ? "متابعة الأعمال ←"
                    : "فتح التفاصيل والتنسيق ←"}
                </span>
              </div>
            </Link>
            );
          })}
        </div>
      )}

      {/* Pending Join Requests Section (max 5) */}
      {pendingRequests.length > 0 && (
        <section className="space-y-3 pt-2">
          <div className="flex items-center gap-2">
            <Hourglass className="h-5 w-5 text-amber-600" />
            <h2 className="text-lg font-extrabold text-emerald-950">
              طلبات الانضمام المعلّقة ({pendingRequests.length} / 5)
            </h2>
          </div>
          <p className="text-xs text-stone-500">
            بمجرد قبولك في أي مجموعة ليوم معين، تُغلق تلقائياً باقي طلباتك المرسلة لنفس اليوم.
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pendingRequests.map((req) => {
              if (!req.group) return null;
              return (
                <Link
                  key={req.id}
                  href={`/groups/${req.group.id}`}
                  className="flex flex-col justify-between rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 transition hover:border-amber-300"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        <Hourglass className="h-3 w-3" />
                        <span>بانتظار موافقة المنشئ</span>
                      </span>
                      <span className="text-[11px] font-bold text-amber-800">
                        {formatPrayerTime(req.group.prayer_time)}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-emerald-950">
                      {req.group.mosque_name}
                    </h3>
                    <p className="flex items-center gap-1 text-xs text-stone-600">
                      <Calendar className="h-3.5 w-3.5 text-emerald-700" />
                      <span>{formatArabicDate(req.group.event_date)}</span>
                    </p>
                  </div>
                  <span className="mt-3 text-xs font-bold text-emerald-800">
                    عرض المجموعة أو إلغاء الطلب ←
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
