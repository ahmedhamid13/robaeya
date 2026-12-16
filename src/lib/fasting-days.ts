import { getCairoDateOffsetISO } from "@/lib/format";

export type FastingDayKind = "weekly" | "white-day" | "both";

export interface SuggestedFastingDay {
  isoDate: string;
  label: string;
  sublabel: string;
  kind: FastingDayKind;
  hijriDay: number | null;
  hijriMonthAr: string | null;
}

const ARABIC_WEEKDAYS = [
  "الأحد",
  "الإثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

function getHijriParts(date: Date): {
  day: number | null;
  monthAr: string | null;
} {
  try {
    const enParts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "numeric",
      timeZone: "UTC",
    }).formatToParts(date);
    const dayStr = enParts.find((p) => p.type === "day")?.value;
    const day = dayStr ? Number.parseInt(dayStr, 10) : NaN;

    const arParts = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {
      month: "long",
      timeZone: "UTC",
    }).formatToParts(date);
    const monthAr = arParts.find((p) => p.type === "month")?.value ?? null;

    return {
      day: Number.isFinite(day) ? day : null,
      monthAr,
    };
  } catch {
    return { day: null, monthAr: null };
  }
}

/**
 * Returns upcoming Sunnah fasting days (Monday, Thursday, and Hijri White Days 13/14/15)
 * over the next `horizonDays` days in Africa/Cairo timezone, with $0 external APIs.
 */
export function getUpcomingFastingDays(
  limit = 6,
  horizonDays = 32
): SuggestedFastingDay[] {
  const results: SuggestedFastingDay[] = [];

  for (let offset = 0; offset < horizonDays && results.length < limit; offset++) {
    const isoDate = getCairoDateOffsetISO(offset);
    const [y, m, d] = isoDate.split("-").map(Number);
    if (!y || !m || !d) continue;

    const utcNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const dow = utcNoon.getUTCDay(); // 1 = Monday, 4 = Thursday
    const isWeekly = dow === 1 || dow === 4;

    const { day: hijriDay, monthAr: hijriMonthAr } = getHijriParts(utcNoon);
    const isWhiteDay =
      hijriDay !== null && (hijriDay === 13 || hijriDay === 14 || hijriDay === 15);

    if (!isWeekly && !isWhiteDay) continue;

    const kind: FastingDayKind =
      isWeekly && isWhiteDay ? "both" : isWhiteDay ? "white-day" : "weekly";

    const dayName = ARABIC_WEEKDAYS[dow] ?? "";
    const shortGreg = new Intl.DateTimeFormat("ar-EG", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(utcNoon);

    const relativePrefix =
      offset === 0 ? "اليوم • " : offset === 1 ? "غداً • " : "";

    const label =
      kind === "white-day"
        ? `${relativePrefix}الأيام البيض (${dayName})`
        : kind === "both"
          ? `${relativePrefix}${dayName} • أيام بيض`
          : `${relativePrefix}صيام ${dayName}`;

    const sublabel =
      isWhiteDay && hijriDay && hijriMonthAr
        ? `${shortGreg} • ${hijriDay} ${hijriMonthAr}`
        : shortGreg;

    results.push({
      isoDate,
      label,
      sublabel,
      kind,
      hijriDay,
      hijriMonthAr,
    });
  }

  return results;
}
