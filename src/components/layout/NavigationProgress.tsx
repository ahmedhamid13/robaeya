"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function NavigationProgressInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  const activeRef = useRef(false);
  const shownRef = useRef(false);
  const startTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRouteKeyRef = useRef(routeKey);

  const clearTimers = useCallback(() => {
    if (startTimerRef.current) {
      clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    if (trickleTimerRef.current) {
      clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const finish = useCallback(() => {
    clearTimers();
    if (!activeRef.current) return;
    activeRef.current = false;
    if (!shownRef.current) return;
    shownRef.current = false;
    finishTimerRef.current = setTimeout(() => {
      setProgress(100);
      finishTimerRef.current = setTimeout(() => {
        setVisible(false);
        finishTimerRef.current = setTimeout(() => {
          setProgress(0);
        }, 220);
      }, 140);
    }, 0);
  }, [clearTimers]);

  const start = useCallback(() => {
    clearTimers();
    activeRef.current = true;
    shownRef.current = false;

    // Tiny delay (60ms) avoids distracting flicker on instant prefetched routes
    startTimerRef.current = setTimeout(() => {
      if (!activeRef.current) return;
      shownRef.current = true;
      setVisible(true);
      setProgress(18);

      trickleTimerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) return prev;
          const remaining = 92 - prev;
          const step = Math.max(1.5, remaining * 0.16);
          return Math.min(90, prev + step);
        });
      }, 180);
    }, 60);

    // Safety net: never leave the bar stuck if navigation is aborted
    safetyTimerRef.current = setTimeout(() => {
      finish();
    }, 10000);
  }, [clearTimers, finish]);

  // Complete progress whenever route (pathname or query) actually changes
  useEffect(() => {
    if (lastRouteKeyRef.current !== routeKey) {
      lastRouteKeyRef.current = routeKey;
      finish();
    }
  }, [routeKey, finish]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const target = e.target as Element | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:") ||
        anchor.hasAttribute("download") ||
        (anchor.target && anchor.target !== "_self")
      ) {
        return;
      }

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (nextUrl.origin !== window.location.origin) return;

      // Ignore clicks pointing to the exact same pathname + search (e.g. hash scroll)
      if (
        nextUrl.pathname === window.location.pathname &&
        nextUrl.search === window.location.search
      ) {
        return;
      }

      start();
    };

    const handlePopState = () => {
      start();
    };

    const handleManualStart = () => {
      start();
    };

    document.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("robaeya:nav-start", handleManualStart);

    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("robaeya:nav-start", handleManualStart);
      clearTimers();
    };
  }, [start, clearTimers]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden transition-opacity duration-200 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <div
        className="h-full w-full origin-right bg-gradient-to-l from-emerald-700 via-emerald-500 to-amber-400 shadow-[0_0_10px_rgba(16,185,129,0.55)] transition-transform duration-200 ease-out dark:from-emerald-400 dark:via-teal-300 dark:to-amber-300"
        style={{
          transform: `scaleX(${progress / 100})`,
        }}
      />
    </div>
  );
}

export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <NavigationProgressInner />
    </Suspense>
  );
}
