"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/client";
import type { AppNotification } from "@/types/database";
import { formatRelativeTime } from "@/lib/format";

export function NotificationsClient({
  userId,
  initialNotifications,
}: {
  userId: string;
  initialNotifications: AppNotification[];
}) {
  const [items, setItems] = useState<AppNotification[]>(initialNotifications);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unreadCount = items.filter((n) => !n.is_read).length;

  const markRead = async (notificationId?: string) => {
    if (!notificationId) setMarkingAll(true);
    setError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationId }),
        });
        if (!res.ok) {
          setError("تعذر تحديث حالة الإشعارات.");
          return;
        }
      } else {
        const supabase = createClient();
        let query = supabase
          .from("notifications")
          .update({ is_read: true })
          .eq("user_id", userId);
        if (notificationId) {
          query = query.eq("id", notificationId);
        } else {
          query = query.eq("is_read", false);
        }
        const { error: updateErr } = await query;
        if (updateErr) {
          setError("تعذر تحديث حالة الإشعارات.");
          return;
        }
      }

      setItems((prev) =>
        prev.map((n) =>
          !notificationId || n.id === notificationId
            ? { ...n, is_read: true }
            : n
        )
      );
      window.dispatchEvent(new Event("robaeya:notifications-updated"));
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.");
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
        >
          {error}
        </div>
      )}
      {unreadCount > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void markRead()}
            disabled={markingAll}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-60"
          >
            {markingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck className="h-4 w-4" />
            )}
            <span>تحديد الكل كمقروء ({unreadCount})</span>
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <Bell className="h-10 w-10 text-stone-300" />
          <h2 className="mt-3 text-base font-extrabold text-stone-800">
            لا توجد إشعارات حالياً
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            ستظهر هنا إشعارات تعديل أو إلغاء أي مجموعة أنت عضو فيها.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => {
            const cardContent = (
              <div
                className={`rounded-2xl border p-4 transition ${
                  n.is_read
                    ? "border-stone-200/80 bg-white"
                    : "border-amber-300 bg-amber-50/70 shadow-xs"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {!n.is_read && (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-600"
                        />
                        <span className="sr-only">إشعار غير مقروء</span>
                      </>
                    )}
                    <h3 className="text-sm font-extrabold text-emerald-950">
                      {n.title}
                    </h3>
                  </div>
                  <span
                    suppressHydrationWarning
                    className="shrink-0 text-[11px] text-stone-500"
                  >
                    {formatRelativeTime(n.created_at)}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-6 text-stone-700">
                  {n.body}
                </p>
              </div>
            );

            return n.group_id ? (
              <Link
                key={n.id}
                href={`/groups/${n.group_id}`}
                onClick={() => {
                  if (!n.is_read) void markRead(n.id);
                }}
                className="block"
              >
                {cardContent}
              </Link>
            ) : (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (!n.is_read) void markRead(n.id);
                }}
                className="block w-full text-right"
              >
                {cardContent}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
