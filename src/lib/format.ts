import type { PrayerTime } from "@/types/database";

export function getCairoTodayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Advances Cairo's current calendar date by `days` using pure UTC calendar math
 * (immune to Egypt's April/October DST 23h/25h transitions).
 */
export function getCairoDateOffsetISO(days: number): string {
  const todayISO = getCairoTodayISO();
  if (days === 0) return todayISO;
  const [y, m, d] = todayISO.split("-").map(Number);
  if (!y || !m || !d) return todayISO;
  const shifted = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function normalizeArabic(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

export function sanitizeNextPath(
  next?: string | null,
  fallback = "/groups"
): string {
  if (!next || /[\u0000-\u001f\u007f]/.test(next)) {
    return fallback;
  }
  if (
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.startsWith("/\\")
  ) {
    try {
      const parsed = new URL(next, "http://localhost");
      if (parsed.origin === "http://localhost") {
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export const GROUP_CLOSE_GRACE_HOURS = 48;
const GROUP_CLOSE_GRACE_MS = GROUP_CLOSE_GRACE_HOURS * 60 * 60 * 1000;

const cairoPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/**
 * Returns the exact UTC timestamp (ms) when a Robaeya group starts in Africa/Cairo:
 * - Dhuhr: 12:00 Africa/Cairo
 * - Asr:   15:30 Africa/Cairo
 * DST-aware without external libraries.
 */
export function getGroupStartTimestampMs(
  eventDate: string,
  prayerTime: PrayerTime
): number {
  const [y, m, d] = eventDate.split("-").map(Number);
  if (!y || !m || !d) return 0;
  const targetHour = prayerTime === "asr" ? 15 : 12;
  const targetMinute = prayerTime === "asr" ? 30 : 0;

  const guessUtcMs = Date.UTC(y, m - 1, d, targetHour, targetMinute, 0);
  const parts = cairoPartsFormatter.formatToParts(new Date(guessUtcMs));
  const getNum = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const cairoWallAsUtcMs = Date.UTC(
    getNum("year"),
    getNum("month") - 1,
    getNum("day"),
    getNum("hour") % 24,
    getNum("minute"),
    getNum("second")
  );
  const offsetMs = cairoWallAsUtcMs - guessUtcMs;
  return guessUtcMs - offsetMs;
}

export type GroupLifecyclePhase =
  | "upcoming"
  | "awaiting_close"
  | "completed"
  | "cancelled";

export interface GroupLifecycleInfo {
  phase: GroupLifecyclePhase;
  startAtMs: number;
  closeDeadlineMs: number;
  hoursRemainingToClose: number;
}

/**
 * Computes the time-based lifecycle phase of a Robaeya group:
 * - `upcoming`: status === 'active' && now < start_at (open for joining)
 * - `awaiting_close`: status === 'active' && start_at <= now < start_at + 48h (joining closed, creator must close)
 * - `completed`: status === 'completed'
 * - `cancelled`: status === 'cancelled' OR (status === 'active' && now >= start_at + 48h)
 */
export function getGroupLifecycleInfo(
  eventDate: string,
  prayerTime: PrayerTime,
  status: string,
  nowMs = Date.now()
): GroupLifecycleInfo {
  const startAtMs = getGroupStartTimestampMs(eventDate, prayerTime);
  const closeDeadlineMs = startAtMs + GROUP_CLOSE_GRACE_MS;

  if (status === "completed") {
    return {
      phase: "completed",
      startAtMs,
      closeDeadlineMs,
      hoursRemainingToClose: 0,
    };
  }
  if (status === "cancelled" || startAtMs <= 0) {
    return {
      phase: "cancelled",
      startAtMs,
      closeDeadlineMs,
      hoursRemainingToClose: 0,
    };
  }
  if (nowMs < startAtMs) {
    return {
      phase: "upcoming",
      startAtMs,
      closeDeadlineMs,
      hoursRemainingToClose: GROUP_CLOSE_GRACE_HOURS,
    };
  }
  if (nowMs < closeDeadlineMs) {
    const hoursRemainingToClose = Math.max(
      1,
      Math.ceil((closeDeadlineMs - nowMs) / (60 * 60 * 1000))
    );
    return {
      phase: "awaiting_close",
      startAtMs,
      closeDeadlineMs,
      hoursRemainingToClose,
    };
  }
  return {
    phase: "cancelled",
    startAtMs,
    closeDeadlineMs,
    hoursRemainingToClose: 0,
  };
}

export function isGroupOpenForJoining(
  eventDate: string,
  prayerTime: PrayerTime,
  status: string,
  nowMs = Date.now()
): boolean {
  return (
    getGroupLifecycleInfo(eventDate, prayerTime, status, nowMs).phase ===
    "upcoming"
  );
}

export function isGroupDateActive(
  eventDate: string,
  status: string,
  prayerTime?: PrayerTime
): boolean {
  if (status !== "active") return false;
  if (prayerTime) {
    const phase = getGroupLifecycleInfo(eventDate, prayerTime, status).phase;
    return phase === "upcoming" || phase === "awaiting_close";
  }
  return eventDate >= getCairoTodayISO();
}

export function formatArabicDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatArabicShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("ar-EG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export function formatPrayerTime(prayer: PrayerTime): string {
  return prayer === "dhuhr" ? "☀️ صلاة الظهر" : "🌇 صلاة العصر";
}

export function formatCompletedScore(count: number): string {
  if (count <= 0) return "٠ رباعيات";
  if (count === 1) return "أتمّ رباعية";
  if (count === 2) return "أتمّ رباعيتين";
  if (count >= 3 && count <= 10) return `أتمّ ${count} رباعيات`;
  return `أتمّ ${count} رباعية`;
}

export function formatRatingSummary(
  ratingSum: number | undefined,
  ratingCount: number | undefined
): { avg: string; countLabel: string } | null {
  const count = Number(ratingCount ?? 0);
  const sum = Number(ratingSum ?? 0);
  if (count <= 0 || sum <= 0) return null;
  const avg = (sum / count).toFixed(1);
  const countLabel =
    count === 1
      ? "تقييم واحد"
      : count === 2
        ? "تقييمان"
        : count >= 3 && count <= 10
          ? `${count} تقييمات`
          : `${count} تقييم`;
  return { avg, countLabel };
}

export function formatDistanceKm(km: number): string {
  if (km < 1) {
    return `${Math.max(50, Math.round(km * 1000))} م`;
  }
  return `${km.toFixed(1)} كم`;
}

export function formatRelativeTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "الآن";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} س`;
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Cairo",
  }).format(date);
}

/**
 * Translates common English Supabase/network errors into clear Arabic messages
 * while preserving already-Arabic server RPC errors.
 */
export function translateError(message?: string | null): string {
  if (!message) return "حدث خطأ غير متوقع. حاول مرة أخرى.";
  // If already contains Arabic characters, return as-is
  if (/[\u0600-\u06FF]/.test(message)) return message;

  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  }
  if (lower.includes("already registered") || lower.includes("user already exists")) {
    return "هذا البريد الإلكتروني مسجل بالفعل. قم بتسجيل الدخول.";
  }
  if (lower.includes("email not confirmed")) {
    return "يرجى تأكيد بريدك الإلكتروني أولاً من الرسالة المرسلة إليك.";
  }
  if (lower.includes("password should be at least") || lower.includes("weak_password")) {
    return "كلمة المرور ضعيفة — يرجى اختيار كلمة مرور أطول وأقوى (٦ أحرف على الأقل).";
  }
  if (lower.includes("different from the old password") || lower.includes("same_password")) {
    return "يجب أن تكون كلمة المرور الجديدة مختلفة عن كلمة المرور الحالية.";
  }
  if (
    lower.includes("invalid email") ||
    lower.includes("unable to validate email") ||
    lower.includes("email_address_invalid") ||
    (lower.includes("email") && lower.includes("invalid"))
  ) {
    return "صيغة البريد الإلكتروني غير صحيحة.";
  }
  if (lower.includes("jwt expired") || lower.includes("invalid jwt") || lower.includes("session_not_found")) {
    return "انتهت جلستك. يرجى تسجيل الدخول مرة أخرى.";
  }
  if (lower.includes("row-level security") || lower.includes("permission denied")) {
    return "ليس لديك صلاحية لتنفيذ هذا الإجراء.";
  }
  if (lower.includes("invalid input syntax") || lower.includes("check constraint")) {
    return "البيانات المدخلة غير صالحة. يرجى مراجعتها والمحاولة مرة أخرى.";
  }
  if (lower.includes("rate limit")) {
    return "تم تجاوز عدد المحاولات المسموح به مؤقتاً. انتظر قليلاً ثم حاول مرة أخرى.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.";
  }
  return "حدث خطأ غير متوقع. حاول مرة أخرى.";
}
