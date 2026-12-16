import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import {
  getCairoDateOffsetISO,
  getCairoTodayISO,
  isGroupOpenForJoining,
} from "@/lib/format";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetActiveGroups } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import { CreateGroupForm } from "@/components/groups/CreateGroupForm";
import type { ActiveGroupSummary } from "@/types/database";

export const metadata: Metadata = {
  title: "إنشاء رباعية جديدة",
  robots: { index: false, follow: false },
};

function parseValidDateParam(raw?: string): string | undefined {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return undefined;
  }
  const todayISO = getCairoTodayISO();
  const maxISO = getCairoDateOffsetISO(365);
  if (raw < todayISO || raw > maxISO) return undefined;
  return raw;
}

export default async function NewGroupPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const resolvedParams = await searchParams;
  const initialDate = parseValidDateParam(resolvedParams?.date);
  const nextPath = initialDate
    ? `/groups/new?date=${initialDate}`
    : "/groups/new";

  let activeGroups: ActiveGroupSummary[] = [];
  let userCountryCode = "EG";

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    if (!localUser) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
    activeGroups = localGetActiveGroups(localUser.id);
    userCountryCode = localUser.country_code || "EG";
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
    const [{ data: activeData }, { data: profile }] = await Promise.all([
      supabase.rpc("get_my_active_groups"),
      supabase
        .from("profiles")
        .select("country_code")
        .eq("id", user.id)
        .maybeSingle(),
    ]);
    activeGroups = (activeData as ActiveGroupSummary[] | null) ?? [];
    userCountryCode = profile?.country_code || "EG";
  }

  const bookedDates = activeGroups.map((g) => g.event_date);
  const upcomingActiveCount = activeGroups.filter((g) =>
    isGroupOpenForJoining(g.event_date, g.prayer_time, "active")
  ).length;

  return (
    <div className="mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6 md:py-10">
      <div>
        <h1 className="text-2xl font-extrabold text-emerald-950 sm:text-3xl">
          إنشاء رباعية جديدة
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          اختر بين تكوين مجموعة رباعية أو رباعية فردية خاصة بك، وحدد اليوم وميعاد الصلاة والمسجد من الخريطة
        </p>
      </div>

      {upcomingActiveCount >= 3 ? (
        <div className="flex flex-col items-center rounded-3xl border border-amber-200 bg-amber-50/80 px-6 py-12 text-center">
          <AlertCircle className="h-10 w-10 text-amber-600" />
          <h2 className="mt-3 text-lg font-extrabold text-stone-900">
            وصلت للحد الأقصى (٣ رباعيات نشطة)
          </h2>
          <p className="mt-1.5 max-w-md text-sm leading-6 text-stone-600">
            يسمح التطبيق بحد أقصى ٣ رباعيات نشطة في أيام مختلفة (فردية أو ضمن مجموعة، بحد واحدة في كل يوم). يمكنك إنشاء رباعية جديدة بعد إتمام أو إلغاء إحدى رباعياتك الحالية.
          </p>
          <Link
            href="/my-group"
            className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-xl bg-emerald-800 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900"
          >
            عرض رباعياتي النشطة
          </Link>
        </div>
      ) : (
        <CreateGroupForm
          userCountryCode={userCountryCode}
          bookedDates={bookedDates}
          initialDate={initialDate}
        />
      )}
    </div>
  );
}
