"use client";

import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/client";

export type AnalyticsEventName =
  | "app_open"
  | "page_view"
  | "auth_signup"
  | "auth_login"
  | "group_create"
  | "group_join"
  | "group_join_request"
  | "group_complete"
  | "share_whatsapp"
  | "share_native"
  | "calendar_download"
  | "status_card_download"
  | "feedback_submit";

const SESSION_ID_KEY = "robaeya_analytics_sid";
let fallbackSessionId: string | null = null;

function generateSessionId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (existing) return existing;
    const sid = generateSessionId();
    window.sessionStorage.setItem(SESSION_ID_KEY, sid);
    return sid;
  } catch {
    if (!fallbackSessionId) {
      fallbackSessionId = generateSessionId();
    }
    return fallbackSessionId;
  }
}

function getDeviceType(): "mobile" | "tablet" | "desktop" | "unknown" {
  if (typeof window === "undefined") return "unknown";
  const w = window.innerWidth;
  if (w < 640) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

function isRunningAsPwa(): boolean {
  if (typeof window === "undefined") return false;
  const standaloneMedia =
    window.matchMedia &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return Boolean(standaloneMedia || iosStandalone);
}

function normalizeReferrer(): string | null {
  if (typeof document === "undefined" || !document.referrer) return null;
  try {
    const refUrl = new URL(document.referrer);
    if (refUrl.origin === window.location.origin) return null;
    const host = refUrl.hostname.toLowerCase().replace(/^www\./, "");
    if (host.includes("facebook.com") || host.includes("fb.com") || host.includes("l.facebook")) {
      return "facebook";
    }
    if (host.includes("whatsapp.com") || host.includes("wa.me")) {
      return "whatsapp";
    }
    if (host.includes("google.")) return "google";
    if (host.includes("instagram.com")) return "instagram";
    if (host.includes("t.co") || host.includes("twitter.com") || host.includes("x.com")) {
      return "x";
    }
    if (host.includes("t.me") || host.includes("telegram.")) return "telegram";
    if (host.includes("chatgpt.com") || host.includes("openai.com")) return "chatgpt";
    if (host.includes("perplexity.ai")) return "perplexity";
    return host.slice(0, 100);
  } catch {
    return null;
  }
}

function getUtmSource(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = params.get("utm_source")?.trim().toLowerCase();
    return utm ? utm.slice(0, 60) : null;
  } catch {
    return null;
  }
}

const BOT_UA_PATTERN =
  /bot|crawler|spider|crawling|headless|lighthouse|pingdom|uptimerobot|facebookexternalhit|whatsapp|slurp/i;

function isLikelyBot(): boolean {
  if (typeof navigator === "undefined") return false;
  if (navigator.webdriver) return true;
  return BOT_UA_PATTERN.test(navigator.userAgent || "");
}

/**
 * Lightweight, non-blocking event tracker (never throws or blocks UX).
 * Stores anonymous usage metrics in Supabase (owner-only readable) or local dev store.
 */
export function trackEvent(
  eventName: AnalyticsEventName,
  meta: Record<string, string | number | boolean | null> = {},
  overridePath?: string
): void {
  if (typeof window === "undefined" || isLikelyBot()) return;

  const payload = {
    p_event_name: eventName,
    p_path: (overridePath ?? window.location.pathname).slice(0, 200),
    p_referrer: eventName === "app_open" ? normalizeReferrer() : null,
    p_utm_source: eventName === "app_open" ? getUtmSource() : null,
    p_device_type: getDeviceType(),
    p_is_pwa: isRunningAsPwa(),
    p_session_id: getOrCreateSessionId(),
    p_meta: meta,
  };

  if (IS_LOCAL_MODE) {
    void fetch("/api/local/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
    return;
  }

  try {
    const supabase = createClient();
    void Promise.resolve(supabase.rpc("log_app_event", payload)).catch(
      () => {}
    );
  } catch {
    // Analytics must never interrupt user actions
  }
}
