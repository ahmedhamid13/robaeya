import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "الإشعارات",
  robots: { index: false, follow: false },
};
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetNotifications } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import { NotificationsClient } from "@/components/notifications/NotificationsClient";
import type { AppNotification } from "@/types/database";

export default async function NotificationsPage() {
  let userId = "";
  let notifications: AppNotification[] = [];

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    if (!localUser) redirect("/login?next=/notifications");
    userId = localUser.id;
    notifications = localGetNotifications(localUser.id);
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login?next=/notifications");
    userId = user.id;

    // Trigger user-scoped time-based lifecycle sync (48h closing reminders & auto-cancellations)
    await supabase.rpc("sync_my_group_time_lifecycle");

    const { data } = await supabase
      .from("notifications")
      .select("id, user_id, group_id, title, body, is_read, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    notifications = (data as AppNotification[]) ?? [];
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-6 md:py-10">
      <div>
        <h1 className="text-2xl font-extrabold text-emerald-950">الإشعارات</h1>
        <p className="mt-1 text-sm text-stone-500">
          تحديثات وتعديلات المجموعات التي تشارك فيها
        </p>
      </div>

      <NotificationsClient
        userId={userId}
        initialNotifications={notifications}
      />
    </div>
  );
}
