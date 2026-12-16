"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Info, LogIn, PlusCircle, User, Users } from "lucide-react";
import { RobaeyaLogo } from "@/components/brand/RobaeyaLogo";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

const AUTH_NAV_ITEMS = [
  { href: "/groups", label: "القريبة", icon: Compass },
  { href: "/my-group", label: "مجموعاتي", icon: Users },
  { href: "/profile", label: "حسابي", icon: User },
];

const GUEST_NAV_ITEMS = [
  { href: "/groups", label: "القريبة", icon: Compass },
  { href: "/about", label: "عن رُبَاعِيَّة", icon: Info },
];

export function TopNav({
  unreadCount,
  isAuthenticated,
}: {
  unreadCount: number;
  isAuthenticated: boolean;
}) {
  const pathname = usePathname();
  const navItems = isAuthenticated ? AUTH_NAV_ITEMS : GUEST_NAV_ITEMS;

  return (
    <header className="sticky top-0 z-40 hidden border-b border-stone-200/80 bg-[#faf8f5]/90 backdrop-blur-md md:block">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" className="transition hover:opacity-90">
          <RobaeyaLogo size="sm" />
        </Link>

        <nav aria-label="التنقل الرئيسي" className="flex items-center gap-1">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active =
              pathname === href ||
              (href === "/groups" &&
                pathname.startsWith("/groups") &&
                pathname !== "/groups/new");
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  active
                    ? "bg-emerald-100/80 text-emerald-900"
                    : "text-stone-600 hover:bg-stone-200/60 hover:text-stone-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          {isAuthenticated ? (
            <>
              <NotificationBell unreadCount={unreadCount} />
              <Link
                href="/groups/new"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-900"
              >
                <PlusCircle className="h-4 w-4" />
                <span>إنشاء مجموعة</span>
              </Link>
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-900"
            >
              <LogIn className="h-4 w-4" />
              <span>تسجيل الدخول</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
