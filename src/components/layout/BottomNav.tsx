"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Info, LogIn, PlusCircle, User, Users } from "lucide-react";

const AUTH_TABS = [
  { href: "/groups", label: "القريبة", icon: Compass },
  { href: "/groups/new", label: "إنشاء", icon: PlusCircle },
  { href: "/my-group", label: "مجموعاتي", icon: Users },
  { href: "/profile", label: "حسابي", icon: User },
];

const GUEST_TABS = [
  { href: "/groups", label: "القريبة", icon: Compass },
  { href: "/about", label: "عن رُبَاعِيَّة", icon: Info },
  { href: "/login", label: "دخول", icon: LogIn },
];

export function BottomNav({ isAuthenticated }: { isAuthenticated: boolean }) {
  const pathname = usePathname();
  const tabs = isAuthenticated ? AUTH_TABS : GUEST_TABS;

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-stone-200/90 bg-white/95 backdrop-blur-md md:hidden"
    >
      <div
        className={`mx-auto grid h-16 max-w-lg items-center px-2 ${
          isAuthenticated ? "grid-cols-4" : "grid-cols-3"
        }`}
      >
        {tabs.map(({ href, label, icon: Icon }) => {
          const isHighlight = href === "/groups/new" || href === "/login";
          const active = isHighlight
            ? pathname === href
            : pathname === href ||
              (href === "/groups" &&
                pathname.startsWith("/groups") &&
                pathname !== "/groups/new");

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition active:scale-95 ${
                active
                  ? "text-emerald-800"
                  : "text-stone-500 active:bg-stone-100"
              }`}
            >
              <span
                className={`flex h-8 w-12 items-center justify-center rounded-full transition ${
                  active
                    ? "bg-emerald-100 text-emerald-800"
                    : isHighlight
                      ? "bg-emerald-800/10 text-emerald-800"
                      : ""
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
