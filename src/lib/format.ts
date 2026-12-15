import type { PrayerTime } from "@/types/database";

export function getCairoTodayISO(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

export function isGroupDateActive(eventDate: string, status: string): boolean {
  return status === "active" && eventDate >= getCairoTodayISO();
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
  if (lower.includes("rate limit")) {
    return "تم تجاوز عدد المحاولات المسموح به مؤقتاً. انتظر قليلاً ثم حاول مرة أخرى.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.";
  }
  return "حدث خطأ غير متوقع. حاول مرة أخرى.";
}
