"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TopNav } from "./TopNav";
import { BottomNav } from "./BottomNav";
import { NavigationProgress } from "./NavigationProgress";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { RobaeyaLogo } from "@/components/brand/RobaeyaLogo";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/client";

const HIDE_CHROME_ROUTES = ["/login", "/reset-password"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hideChrome = HIDE_CHROME_ROUTES.some((route) =>
    pathname.startsWith(route)
  );
  const [unreadCount, setUnreadCount] = useState(0);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // In local development, unregister any leftover production Service Worker
  // so stale cached JS bundles never cause hydration mismatches.
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.getRegistrations().then((regs) => {
      if (regs.length === 0) return;
      void Promise.all(regs.map((r) => r.unregister())).then(() => {
        if ("caches" in window) {
          void caches
            .keys()
            .then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
        }
      });
    });
  }, []);

  // Fetch auth status & unread notifications once on mount + on auth/notification events
  // (avoids redundant auth + DB round-trips on every single route navigation)
  useEffect(() => {
    if (hideChrome) return;
    let cancelled = false;
    let requestSeq = 0;

    const loadUnread = async () => {
      const seq = ++requestSeq;
      try {
        if (IS_LOCAL_MODE) {
          const res = await fetch("/api/local/notifications");
          if (!res.ok || cancelled || seq !== requestSeq) return;
          const data = (await res.json()) as {
            authenticated?: boolean;
            unreadCount?: number;
          };
          if (!cancelled && seq === requestSeq) {
            setIsAuthenticated(Boolean(data.authenticated));
            setUnreadCount(data.unreadCount ?? 0);
          }
          return;
        }

        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user ?? null;
        if (!user || cancelled || seq !== requestSeq) {
          if (!cancelled && seq === requestSeq) {
            setIsAuthenticated(false);
            setUnreadCount(0);
          }
          return;
        }

        if (!cancelled && seq === requestSeq) setIsAuthenticated(true);

        const { count } = await supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("is_read", false);

        if (!cancelled && seq === requestSeq) setUnreadCount(count ?? 0);
      } catch {
        // Ignore transient network errors
      }
    };

    void loadUnread();
    const onRefresh = () => {
      void loadUnread();
    };
    window.addEventListener("robaeya:notifications-updated", onRefresh);
    if (IS_LOCAL_MODE) {
      window.addEventListener("robaeya:auth-changed", onRefresh);
    }

    let authSubscription: { unsubscribe: () => void } | null = null;
    if (!IS_LOCAL_MODE) {
      const supabase = createClient();
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (cancelled || event === "INITIAL_SESSION") return;
        setIsAuthenticated(Boolean(session?.user));
        if (session?.user) {
          void loadUnread();
        } else {
          ++requestSeq;
          setUnreadCount(0);
        }
      });
      authSubscription = data.subscription;
    }

    return () => {
      cancelled = true;
      window.removeEventListener("robaeya:notifications-updated", onRefresh);
      if (IS_LOCAL_MODE) {
        window.removeEventListener("robaeya:auth-changed", onRefresh);
      }
      authSubscription?.unsubscribe();
    };
  }, [hideChrome]);

  if (hideChrome) {
    return (
      <>
        <NavigationProgress />
        <main key={pathname} className="robaeya-page-enter min-h-dvh">
          {children}
        </main>
      </>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-[#faf8f5]">
      <NavigationProgress />
      <InstallBanner />
      <TopNav unreadCount={unreadCount} isAuthenticated={isAuthenticated} />

      {/* Compact mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-stone-200/80 bg-[#faf8f5] px-4 md:hidden">
        <Link href="/">
          <RobaeyaLogo size="sm" />
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          {isAuthenticated && <NotificationBell unreadCount={unreadCount} />}
        </div>
      </header>

      <main key={pathname} className="robaeya-page-enter flex-1">
        {children}
      </main>

      <footer className="border-t border-stone-200/80 bg-[#faf8f5] px-4 pt-6 pb-24 text-center text-xs text-stone-500 md:py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 sm:flex-row">
          <p>© ٢٠٢٦ رُبَاعِيَّة — جميع الحقوق محفوظة</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <Link
              href="/about"
              className="inline-flex min-h-[44px] items-center font-semibold transition hover:text-emerald-800"
            >
              عن رُبَاعِيَّة
            </Link>
            <Link
              href="/sunnah"
              className="inline-flex min-h-[44px] items-center font-semibold transition hover:text-emerald-800"
            >
              سنن الأعمال الأربعة
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-[44px] items-center font-semibold transition hover:text-emerald-800"
            >
              الخصوصية وإخلاء المسؤولية
            </Link>
            {isAuthenticated && (
              <Link
                href="/feedback"
                className="inline-flex min-h-[44px] items-center font-semibold transition hover:text-emerald-800"
              >
                الشكاوى والاقتراحات
              </Link>
            )}
          </div>
        </div>
      </footer>

      <BottomNav isAuthenticated={isAuthenticated} />
    </div>
  );
}
