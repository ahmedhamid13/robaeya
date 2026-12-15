import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "حسابي",
  robots: { index: false, follow: false },
};
import { Mail, Users } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetActiveGroups } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import { ProfileEditorClient } from "@/components/profile/ProfileEditorClient";
import { SignOutButton } from "@/components/profile/SignOutButton";
import type { ActiveGroupSummary } from "@/types/database";

export default async function ProfilePage() {
  let userId = "";
  let userEmail = "";
  let displayName = "مستخدم رباعية";
  let countryCode = "EG";
  let activeGroupCount = 0;

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    if (!localUser) redirect("/login?next=/profile");
    userId = localUser.id;
    userEmail = localUser.email;
    displayName = localUser.full_name;
    countryCode = localUser.country_code || "EG";
    activeGroupCount = localGetActiveGroups(localUser.id).length;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login?next=/profile");

    const [{ data: profile }, { data: activeData }] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, country_code, avatar_url")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.rpc("get_my_active_groups"),
    ]);

    userId = user.id;
    userEmail = user.email ?? "";
    displayName =
      profile?.full_name ||
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split("@")[0] ||
      "مستخدم رباعية";
    countryCode = profile?.country_code || "EG";
    activeGroupCount = ((activeData as ActiveGroupSummary[] | null) ?? []).length;
  }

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
            <p className="flex items-center gap-1.5 truncate text-xs text-stone-500">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              <span dir="ltr">{userEmail}</span>
            </p>
          </div>
        </div>

        <hr className="border-stone-100" />

        <ProfileEditorClient
          userId={userId}
          initialName={displayName}
          initialCountryCode={countryCode}
        />

        <hr className="border-stone-100" />

        <div className="flex flex-col gap-3 rounded-2xl bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-white">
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

        <SignOutButton />
      </div>
    </div>
  );
}
