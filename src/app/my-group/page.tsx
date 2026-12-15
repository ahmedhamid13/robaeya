import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Calendar,
  Clock,
  Compass,
  Crown,
  Globe,
  Lock,
  PlusCircle,
  User,
  Users,
} from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetActiveGroups } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import type { ActiveGroupSummary } from "@/types/database";
import { formatArabicDate, formatPrayerTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "رباعياتي النشطة",
  robots: { index: false, follow: false },
};

export default async function MyGroupPage() {
  let activeGroups: ActiveGroupSummary[] = [];

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    if (!localUser) redirect("/login?next=/my-group");
    activeGroups = localGetActiveGroups(localUser.id);
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login?next=/my-group");
    const { data } = await supabase.rpc("get_my_active_groups");
    activeGroups = ((data as ActiveGroupSummary[] | null) ?? []).map((g) => ({
      ...g,
      member_count: Number(g.member_count),
    }));
  }

  return (
    <div className="mx-auto max-w-4xl space-y-7 px-4 py-8 sm:px-6 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-emerald-950 sm:text-3xl">
            رباعياتي النشطة ({activeGroups.length} / 3)
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            يمكنك تسجيل رباعية واحدة في كل يوم (فردية أو ضمن مجموعة)، بحد أقصى ٣ رباعيات نشطة في أيام مختلفة
          </p>
        </div>

        {activeGroups.length > 0 && activeGroups.length < 3 && (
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
          {activeGroups.map((g) => (
            <Link
              key={g.id}
              href={`/groups/${g.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
            >
              <div className="space-y-3">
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

              <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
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
          ))}
        </div>
      )}
    </div>
  );
}
