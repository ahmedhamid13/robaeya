import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Award,
  Calendar,
  CheckCircle2,
  Lock,
  Mail,
  MessageSquarePlus,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getUpcomingFastingDays } from "@/lib/fasting-days";
import {
  formatCompletedScore,
  formatRatingSummary,
  isGroupOpenForJoining,
} from "@/lib/format";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetActiveGroups } from "@/lib/local-store";
import { MILESTONES, getMilestoneProgress } from "@/lib/milestones";
import { createClient } from "@/lib/supabase/server";
import { ProfileEditorClient } from "@/components/profile/ProfileEditorClient";
import { SignOutButton } from "@/components/profile/SignOutButton";
import { DeleteAccountButton } from "@/components/profile/DeleteAccountButton";
import type { ActiveGroupSummary } from "@/types/database";

export const metadata: Metadata = {
  title: "حسابي",
  robots: { index: false, follow: false },
};

export default async function ProfilePage() {
  let userId = "";
  let userEmail = "";
  let displayName = "مستخدم رباعية";
  let countryCode = "EG";
  let phone: string | null = null;
  let completedCount = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  let activeGroupCount = 0;

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    if (!localUser) redirect("/login?next=/profile");
    userId = localUser.id;
    userEmail = localUser.email;
    displayName = localUser.full_name;
    countryCode = localUser.country_code || "EG";
    phone = localUser.phone ?? null;
    completedCount = localUser.completed_count ?? 0;
    ratingSum = localUser.rating_sum ?? 0;
    ratingCount = localUser.rating_count ?? 0;
    activeGroupCount = localGetActiveGroups(localUser.id).filter((g) =>
      isGroupOpenForJoining(g.event_date, g.prayer_time, "active")
    ).length;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login?next=/profile");

    const [{ data: profile }, { data: activeData }, { data: myPhone }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select(
            "full_name, country_code, completed_count, rating_sum, rating_count, avatar_url"
          )
          .eq("id", user.id)
          .maybeSingle(),
        supabase.rpc("get_my_active_groups"),
        supabase.rpc("get_my_phone"),
      ]);

    userId = user.id;
    userEmail = user.email ?? "";
    displayName =
      profile?.full_name ||
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split("@")[0] ||
      "مستخدم رباعية";
    countryCode = profile?.country_code || "EG";
    phone = (myPhone as string | null | undefined) ?? null;
    completedCount = Number(profile?.completed_count ?? 0);
    ratingSum = Number(profile?.rating_sum ?? 0);
    ratingCount = Number(profile?.rating_count ?? 0);
    activeGroupCount = ((activeData as ActiveGroupSummary[] | null) ?? []).filter(
      (g) => isGroupOpenForJoining(g.event_date, g.prayer_time, "active")
    ).length;
  }

  const ratingSummary = formatRatingSummary(ratingSum, ratingCount);
  const milestoneProgress = getMilestoneProgress(completedCount);
  const nextFastingDay =
    activeGroupCount === 0 ? (getUpcomingFastingDays(1)[0] ?? null) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-6 md:py-10">
      <div>
        <h1 className="text-2xl font-extrabold text-emerald-950">حسابي</h1>
        <p className="mt-1 text-sm text-stone-500">
          إدارة بياناتك الشخصية وحالة مجموعتك النشطة
        </p>
      </div>

      <div className="space-y-6 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-xl font-extrabold text-emerald-900">
            {displayName.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold text-stone-900">
              {displayName}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-stone-500">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              <span dir="ltr" className="min-w-0 truncate">
                {userEmail}
              </span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
              <Award className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-stone-600">رصيد الموثوقية</p>
              <p className="text-sm font-extrabold text-amber-950">
                {completedCount > 0
                  ? formatCompletedScore(completedCount)
                  : "٠ رباعيات مكتملة"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-amber-300">
              <Star className="h-5 w-5 fill-amber-300" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-stone-600">التقييم العام</p>
              {ratingSummary ? (
                <p className="text-sm font-extrabold text-amber-950">
                  <span dir="ltr">{ratingSummary.avg} / 5</span>{" "}
                  <span className="text-xs font-semibold text-stone-600">
                    ({ratingSummary.countLabel})
                  </span>
                </p>
              ) : (
                <p className="text-sm font-extrabold text-stone-700">
                  لا توجد تقييمات بعد
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Milestones Section */}
        <div className="space-y-3 rounded-2xl border border-stone-200/80 bg-[#faf8f5] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-extrabold text-emerald-950">
                شارات رحلتك مع الرباعية
              </h2>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
              {milestoneProgress.unlocked.length} / {MILESTONES.length}
            </span>
          </div>

          <div className="space-y-1.5">
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-stone-200"
              role="progressbar"
              aria-valuenow={milestoneProgress.progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={
                milestoneProgress.next
                  ? "التقدم نحو الشارة التالية"
                  : "اكتمال جميع شارات الرباعية"
              }
            >
              <div
                className="h-full rounded-full bg-emerald-800 transition-all dark:bg-emerald-400"
                style={{ width: `${milestoneProgress.progressPercent}%` }}
              />
            </div>
            <p className="text-xs font-semibold text-stone-600">
              {milestoneProgress.next
                ? `متبقي ${
                    milestoneProgress.remaining === 1
                      ? "رباعية واحدة"
                      : milestoneProgress.remaining === 2
                        ? "رباعيتان"
                        : `${milestoneProgress.remaining} رباعيات`
                  } للوصول إلى شارة «${milestoneProgress.next.title}»`
                : "ما شاء الله! أتممت جميع الشارات — نسأل الله لك القبول والثبات."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {MILESTONES.map((milestone) => {
              const isUnlocked = completedCount >= milestone.threshold;
              return (
                <div
                  key={milestone.id}
                  className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                    isUnlocked
                      ? "border-emerald-200 bg-emerald-50/70"
                      : "border-stone-200/80 bg-white"
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      isUnlocked
                        ? "bg-emerald-800 text-amber-300"
                        : "bg-stone-100 text-stone-400"
                    }`}
                  >
                    {isUnlocked ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p
                        className={`text-xs font-extrabold ${
                          isUnlocked ? "text-emerald-950" : "text-stone-700"
                        }`}
                      >
                        {milestone.title}
                      </p>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          isUnlocked
                            ? "bg-amber-100 text-amber-800"
                            : "bg-stone-100 text-stone-500"
                        }`}
                      >
                        {isUnlocked
                          ? "مكتسبة"
                          : `${milestone.threshold} ${
                              milestone.threshold === 1 ? "رباعية" : "رباعيات"
                            }`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-4 text-stone-500">
                      {milestone.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <hr className="border-stone-100" />

        <ProfileEditorClient
          userId={userId}
          initialName={displayName}
          initialCountryCode={countryCode}
          initialPhone={phone}
        />

        <hr className="border-stone-100" />

        <div className="flex flex-col gap-3 rounded-2xl bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-950">
                {activeGroupCount > 0
                  ? `لديك ${activeGroupCount} من ٣ مجموعات نشطة حالياً`
                  : "لست في أي مجموعة نشطة حالياً"}
              </p>
              <p className="text-xs text-stone-600">
                {activeGroupCount > 0
                  ? "يمكنك متابعة التفاصيل والتنسيق مع الأعضاء"
                  : "يمكنك إنشاء مجموعة أو الانضمام لأقرب مجموعة"}
              </p>
            </div>
          </div>
          <Link
            href={activeGroupCount > 0 ? "/my-group" : "/groups"}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
          >
            {activeGroupCount > 0 ? "عرض مجموعاتي" : "تصفح المجموعات"}
          </Link>
        </div>

        {activeGroupCount === 0 && nextFastingDay && (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white">
                <Calendar className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-800">
                  أقرب يوم صيام مستحب
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-emerald-950">
                  {nextFastingDay.label}
                </p>
                <p className="text-xs text-stone-600">
                  {nextFastingDay.sublabel}
                </p>
              </div>
            </div>
            <Link
              href={`/groups/new?date=${nextFastingDay.isoDate}`}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-emerald-800 px-4 py-2 text-center text-xs font-bold text-white transition hover:bg-emerald-900"
            >
              خطّط لهذا اليوم
            </Link>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
              <MessageSquarePlus aria-hidden="true" className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-950">
                شكوى أو اقتراح تحسين
              </p>
              <p className="text-xs text-stone-600">
                أبلغ عن مشكلة تقنية أو شاركنا فكرة لتطوير التطبيق
              </p>
            </div>
          </div>
          <Link
            href="/feedback"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-bold text-emerald-900 transition hover:border-emerald-300 hover:bg-emerald-50/70"
          >
            إرسال رسالة
          </Link>
        </div>

        <SignOutButton />

        <hr className="border-stone-100" />

        <DeleteAccountButton />
      </div>
    </div>
  );
}
