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

// Hoisted module-level formatters (zero per-loop allocation overhead)
const hijriNumericFormatter = (() => {
  try {
    return new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return null;
  }
})();

const hijriMonthArFormatter = (() => {
  try {
    return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {
      month: "long",
      timeZone: "UTC",
    });
  } catch {
    return null;
  }
})();

const shortGregFormatter = new Intl.DateTimeFormat("ar-EG", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function getHijriParts(date: Date): {
  day: number | null;
  month: number | null;
  monthAr: string | null;
} {
  if (!hijriNumericFormatter || !hijriMonthArFormatter) {
    return { day: null, month: null, monthAr: null };
  }
  try {
    const enParts = hijriNumericFormatter.formatToParts(date);
    const dayStr = enParts.find((p) => p.type === "day")?.value;
    const monthStr = enParts.find((p) => p.type === "month")?.value;
    const day = dayStr ? Number.parseInt(dayStr, 10) : NaN;
    const month = monthStr ? Number.parseInt(monthStr, 10) : NaN;

    const arParts = hijriMonthArFormatter.formatToParts(date);
    const monthAr = arParts.find((p) => p.type === "month")?.value ?? null;

    return {
      day: Number.isFinite(day) ? day : null,
      month: Number.isFinite(month) ? month : null,
      monthAr,
    };
  } catch {
    return { day: null, month: null, monthAr: null };
  }
}

/**
 * Checks whether a Hijri date is one of the 5 Islamically prohibited fasting days:
 * 1 Shawwal (Eid al-Fitr) and 10–13 Dhul-Hijjah (Eid al-Adha & Days of Tashreeq).
 */
function isProhibitedFastingDay(
  hijriMonth: number | null,
  hijriDay: number | null
): boolean {
  if (hijriMonth === null || hijriDay === null) return false;
  if (hijriMonth === 10 && hijriDay === 1) return true;
  if (hijriMonth === 12 && hijriDay >= 10 && hijriDay <= 13) return true;
  return false;
}

/**
 * Returns upcoming Sunnah fasting days (Monday, Thursday, and Hijri White Days 13/14/15)
 * over the next `horizonDays` days in Africa/Cairo timezone, excluding prohibited days.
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
    const { day: hijriDay, month: hijriMonth, monthAr: hijriMonthAr } =
      getHijriParts(utcNoon);

    if (isProhibitedFastingDay(hijriMonth, hijriDay)) continue;

    const dow = utcNoon.getUTCDay(); // 1 = Monday, 4 = Thursday
    const isWeekly = dow === 1 || dow === 4;
    const isWhiteDay =
      hijriDay !== null && (hijriDay === 13 || hijriDay === 14 || hijriDay === 15);

    if (!isWeekly && !isWhiteDay) continue;

    const kind: FastingDayKind =
      isWeekly && isWhiteDay ? "both" : isWhiteDay ? "white-day" : "weekly";

    const dayName = ARABIC_WEEKDAYS[dow] ?? "";
    const shortGreg = shortGregFormatter.format(utcNoon);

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
