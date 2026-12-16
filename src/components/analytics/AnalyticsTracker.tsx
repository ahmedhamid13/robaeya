"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/analytics";

const OPEN_LOGGED_KEY = "robaeya_open_logged";

/**
 * Tracks a single `app_open` per browser session (captures referrer/UTM/PWA/device)
 * plus deduplicated `page_view` events on route navigation.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const openCheckedRef = useRef(false);
  const lastTrackedPathRef = useRef<string | null>(null);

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

  useEffect(() => {
    if (!pathname || lastTrackedPathRef.current === pathname) return;
    lastTrackedPathRef.current = pathname;
    trackEvent("page_view", {}, pathname);
  }, [pathname]);

  return null;
}
