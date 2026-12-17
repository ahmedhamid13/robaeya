"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/analytics";

const OPEN_LOGGED_KEY = "robaeya_open_logged";

/**
 * Tracks a single `app_open` per browser session (captures landing path, referrer, UTM, PWA, device).
 * Individual page views are already tracked for free by `@vercel/analytics`,
 * keeping Supabase PostgreSQL write IOPS & WAL minimal on the Free Tier.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const openCheckedRef = useRef(false);

  useEffect(() => {
    if (openCheckedRef.current) return;
    openCheckedRef.current = true;
    try {
      if (!window.sessionStorage.getItem(OPEN_LOGGED_KEY)) {
        window.sessionStorage.setItem(OPEN_LOGGED_KEY, "1");
        trackEvent("app_open", {}, pathname);
      }
    } catch {
      trackEvent("app_open", {}, pathname);
    }
  }, [pathname]);

  return null;
}
