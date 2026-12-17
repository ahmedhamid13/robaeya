import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetMyFeedback } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import { FeedbackClient } from "@/components/feedback/FeedbackClient";
import type { UserFeedbackItem } from "@/types/database";

export const metadata: Metadata = {
  title: "الشكاوى والاقتراحات",
  robots: { index: false, follow: false },
};

export default async function FeedbackPage() {
  let items: UserFeedbackItem[] = [];

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    if (!localUser) redirect("/login?next=/feedback");
    items = localGetMyFeedback(localUser.id);
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login?next=/feedback");

    const { data } = await supabase
      .from("user_feedback")
      .select("id, category, subject, message, status, page_path, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);

    items = (data as UserFeedbackItem[]) ?? [];
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-6 md:py-10">
      <div>
        <h1 className="text-2xl font-extrabold text-emerald-950">
          الشكاوى وطلبات التحسين
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          شاركنا أي مشكلة واجهتك أو فكرة تساعد في تطوير رُبَاعِيَّة — نقرأ كل رسالة بعناية.
        </p>
      </div>

      <FeedbackClient initialItems={items} />
    </div>
  );
}
