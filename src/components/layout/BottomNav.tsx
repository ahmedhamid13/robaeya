"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, PlusCircle, User, Users } from "lucide-react";

const TABS = [
  { href: "/groups", label: "القريبة", icon: Compass },
  { href: "/groups/new", label: "إنشاء", icon: PlusCircle },
  { href: "/my-group", label: "مجموعاتي", icon: Users },
  { href: "/profile", label: "حسابي", icon: User },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-stone-200/90 bg-white/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-4 items-center px-2">
        {TABS.map(({ href, label, icon: Icon }) => {
          const isCreate = href === "/groups/new";
          const active = isCreate
            ? pathname === "/groups/new"
            : pathname === href ||
              (href === "/groups" &&
                pathname.startsWith("/groups") &&
                pathname !== "/groups/new");

          return (
            <Link
              key={href}
              href={href}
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
                    : isCreate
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
