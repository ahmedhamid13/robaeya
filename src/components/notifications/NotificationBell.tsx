"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";

export function NotificationBell({ unreadCount }: { unreadCount: number }) {
  const pathname = usePathname();
  const active = pathname === "/notifications";

  return (
    <Link
      href="/notifications"
      aria-label="الإشعارات"
      className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
        active
          ? "bg-emerald-100 text-emerald-900"
          : "text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
      }`}
    >
      <Bell className="h-5 w-5" />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -left-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-[#faf8f5]">
          {unreadCount > 9 ? "+9" : unreadCount}
        </span>
      )}
    </Link>
  );
}
