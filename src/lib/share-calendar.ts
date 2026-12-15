import type { RobaeyaGroup } from "@/types/database";
import { formatArabicDate, formatPrayerTime } from "@/lib/format";

/**
 * Escapes text values according to RFC 5545 (iCalendar) Section 3.3.11.
 */
function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Formats a UTC Date as iCalendar UTC timestamp: YYYYMMDDTHHMMSSZ
 */
function formatUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Builds the canonical URL for sharing a Robaeya group.
 */
export function buildGroupShareUrl(
  group: Pick<RobaeyaGroup, "id" | "visibility" | "invite_code">,
  origin: string,
  includeInviteCode: boolean
): string {
  const base = origin.replace(/\/+$/, "");
  if (
    includeInviteCode &&
    group.visibility === "private" &&
    group.invite_code
  ) {
    return `${base}/join?code=${encodeURIComponent(group.invite_code)}`;
  }
  return `${base}/groups/${encodeURIComponent(group.id)}`;
}

/**
 * Builds a clean, formatted Arabic invitation message suitable for WhatsApp and Web Share.
 */
export function buildGroupShareMessage(
  group: Pick<
    RobaeyaGroup,
    | "id"
    | "mosque_name"
    | "mosque_address"
    | "event_date"
    | "prayer_time"
    | "visibility"
    | "invite_code"
  >,
  origin: string,
  includeInviteCode: boolean
): { title: string; text: string; url: string; fullMessage: string } {
  const url = buildGroupShareUrl(group, origin, includeInviteCode);
  const dateLabel = formatArabicDate(group.event_date);
  const prayerLabel = formatPrayerTime(group.prayer_time);

  const lines: string[] = [
    "✨ دعوة للانضمام لمجموعة رُبَاعِيَّة",
    `🕌 المسجد: ${group.mosque_name}`,
  ];

  if (group.mosque_address) {
    lines.push(`📍 العنوان: ${group.mosque_address}`);
  }

  lines.push(`📅 اليوم: ${dateLabel}`);
  lines.push(`⏰ الميعاد: ${prayerLabel}`);

  if (
    includeInviteCode &&
    group.visibility === "private" &&
    group.invite_code
  ) {
    lines.push(`🔐 كود الانضمام: ${group.invite_code}`);
  }

  lines.push("«ما اجتَمَعنَ في امرِئٍ إلَّا دَخَلَ الجَنَّةَ»");

  const text = lines.join("\n");
  const fullMessage = `${text}\n🔗 ${url}`;

  return {
    title: `مجموعة رُبَاعِيَّة — ${group.mosque_name}`,
    text,
    url,
    fullMessage,
  };
}

/**
 * Builds a WhatsApp share deep link (`wa.me`) that works on both mobile and desktop.
 */
export function buildWhatsAppShareUrl(fullMessage: string): string {
  return `https://wa.me/?text=${encodeURIComponent(fullMessage)}`;
}

/**
 * Generates an RFC 5545 compliant `.ics` calendar file for a Robaeya group or solo Robaeya.
 * Uses floating local time so the reminder matches the user's local prayer clock.
 */
export function buildGroupIcsContent(
  group: Pick<
    RobaeyaGroup,
    | "id"
    | "mosque_name"
    | "mosque_address"
    | "mosque_lat"
    | "mosque_lng"
    | "event_date"
    | "prayer_time"
    | "visibility"
    | "description"
  >,
  origin: string
): string {
  const compactDate = group.event_date.replace(/-/g, "");
  const isDhuhr = group.prayer_time === "dhuhr";
  const startLocal = `${compactDate}T${isDhuhr ? "120000" : "153000"}`;
  const endLocal = `${compactDate}T${isDhuhr ? "133000" : "170000"}`;
  const nightBeforeTrigger = isDhuhr ? "-PT16H" : "-PT19H30M";

  const prayerLabel = isDhuhr ? "صلاة الظهر" : "صلاة العصر";
  const isSolo = group.visibility === "solo";
  const summary = isSolo
    ? `رُبَاعِيَّة فردية — ${group.mosque_name} (${prayerLabel})`
    : `رُبَاعِيَّة — ${group.mosque_name} (${prayerLabel})`;

  const location = group.mosque_address
    ? `${group.mosque_name}، ${group.mosque_address}`
    : group.mosque_name;

  const groupUrl = `${origin.replace(/\/+$/, "")}/groups/${encodeURIComponent(group.id)}`;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${group.mosque_lat},${group.mosque_lng}`
  )}`;

  const descParts = [
    "أعمال الرباعية الأربعة:",
    "1. الصيام بنية صالحة",
    `2. اتباع الجنازة بعد ${prayerLabel} في ${group.mosque_name}`,
    "3. إطعام مسكين في نفس اليوم",
    "4. عيادة مريض والدعاء له",
  ];
  if (group.description?.trim()) {
    descParts.push("", `خطة المجموعة:\n${group.description.trim()}`);
  }
  descParts.push("", `رابط المجموعة: ${groupUrl}`, `الموقع على الخريطة: ${mapsUrl}`);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Robaeya//Robaeya PWA//AR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:robaeya-${group.id}@robaeya.app`,
    `DTSTAMP:${formatUtcStamp(new Date())}`,
    `DTSTART:${startLocal}`,
    `DTEND:${endLocal}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `GEO:${group.mosque_lat};${group.mosque_lng}`,
    `URL:${groupUrl}`,
    `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `TRIGGER:${nightBeforeTrigger}`,
    `DESCRIPTION:${escapeIcsText("تذكير: غداً يوم رُبَاعِيَّة — لا تنسَ نية الصيام والسحور")}`,
    "END:VALARM",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT60M",
    `DESCRIPTION:${escapeIcsText(`تذكير: موعد ${prayerLabel} واتباع الجنازة في ${group.mosque_name} بعد ساعة`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.join("\r\n")}\r\n`;
}

/**
 * Triggers a browser download of the `.ics` calendar file for the group.
 */
export function downloadGroupIcs(
  group: Pick<
    RobaeyaGroup,
    | "id"
    | "mosque_name"
    | "mosque_address"
    | "mosque_lat"
    | "mosque_lng"
    | "event_date"
    | "prayer_time"
    | "visibility"
    | "description"
  >,
  origin: string
): void {
  const ics = buildGroupIcsContent(group, origin);
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = `robaeya-${group.event_date}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
