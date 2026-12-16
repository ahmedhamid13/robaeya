import type { Metadata } from "next";
import Link from "next/link";
import { PlusCircle } from "lucide-react";

export const metadata: Metadata = {
  title: "المجموعات القريبة",
  description:
    "ابحث بموقعك عن أقرب مجموعات رباعية المفتوحة لصلاة الظهر أو العصر، أو انضم لمجموعة مقفولة بكود الدعوة.",
  alternates: { canonical: "/groups" },
};
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { isGroupOpenForJoining } from "@/lib/format";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetActiveGroups } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import { NearbyGroupsClient } from "@/components/groups/NearbyGroupsClient";
import type { ActiveGroupSummary } from "@/types/database";

export default async function GroupsPage() {
  let isAuthenticated = false;
  let activeGroupCount = 0;

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    isAuthenticated = Boolean(localUser);
    activeGroupCount = localGetActiveGroups(localUser?.id ?? null).filter((g) =>
      isGroupOpenForJoining(g.event_date, g.prayer_time, "active")
    ).length;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(user);
    if (user) {
      const { data } = await supabase.rpc("get_my_active_groups");
      activeGroupCount = ((data as ActiveGroupSummary[] | null) ?? []).filter(
        (g) => isGroupOpenForJoining(g.event_date, g.prayer_time, "active")
      ).length;
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-emerald-950 sm:text-3xl">
            المجموعات القريبة منك
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            اختر مجموعة مفتوحة قريبة من موقعك أو انضم لمجموعة مقفولة بكود الدعوة
          </p>
        </div>

        {activeGroupCount < 3 && (
          <Link
            href="/groups/new"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-900 md:hidden"
          >
            <PlusCircle className="h-4 w-4" />
            <span>إنشاء مجموعة جديدة</span>
          </Link>
        )}
      </div>

      <NearbyGroupsClient
        isAuthenticated={isAuthenticated}
        activeGroupCount={activeGroupCount}
      />
    </div>
  );
}
