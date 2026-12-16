import { ImageResponse } from "next/og";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { localGetGroupDetail } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import { formatArabicShortDate, isGroupDateActive } from "@/lib/format";
import type { PrayerTime } from "@/types/database";

export const alt = "دعوة مجموعة رُبَاعِيَّة";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

interface PublicOgGroup {
  mosque_name: string;
  event_date: string;
  prayer_time: PrayerTime;
  max_members: number;
  status: string;
  member_count: number | null;
}

let cachedCairoFont: ArrayBuffer | null = null;
let inFlightFontPromise: Promise<ArrayBuffer | null> | null = null;
let fontFailureCooldownUntil = 0;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function loadCairoBoldFont(): Promise<ArrayBuffer | null> {
  if (cachedCairoFont) return cachedCairoFont;
  if (Date.now() < fontFailureCooldownUntil) return null;
  if (inFlightFontPromise) return inFlightFontPromise;

  inFlightFontPromise = (async () => {
    try {
      const cssRes = await fetch(
        "https://fonts.googleapis.com/css2?family=Cairo:wght@700&display=swap",
        {
          headers: {
            // Request TTF format (Satori supports TTF/OTF/WOFF, not WOFF2)
            "User-Agent":
              "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1",
          },
          signal: AbortSignal.timeout(2500),
        }
      );
      if (!cssRes.ok) {
        fontFailureCooldownUntil = Date.now() + 60_000;
        return null;
      }
      const css = await cssRes.text();
      const match =
        css.match(/src:\s*url\(([^)]+)\)\s*format\(['"]truetype['"]\)/i) ??
        css.match(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/i);
      if (!match?.[1]) {
        fontFailureCooldownUntil = Date.now() + 60_000;
        return null;
      }

      const fontRes = await fetch(match[1], {
        signal: AbortSignal.timeout(2500),
      });
      if (!fontRes.ok) {
        fontFailureCooldownUntil = Date.now() + 60_000;
        return null;
      }
      const buffer = await fontRes.arrayBuffer();
      cachedCairoFont = buffer;
      return buffer;
    } catch {
      fontFailureCooldownUntil = Date.now() + 60_000;
      return null;
    } finally {
      inFlightFontPromise = null;
    }
  })();

  return inFlightFontPromise;
}

async function fetchPublicGroupForOg(id: string): Promise<PublicOgGroup | null> {
  if (!UUID_REGEX.test(id)) return null;
  try {
    if (IS_LOCAL_MODE) {
      const detail = localGetGroupDetail(id, null);
      if (!detail || detail.group.visibility !== "public") return null;
      return {
        mosque_name: detail.group.mosque_name,
        event_date: detail.group.event_date,
        prayer_time: detail.group.prayer_time,
        max_members: detail.group.max_members,
        status: detail.group.status,
        member_count: detail.members.length,
      };
    }

    const supabase = await createClient();
    const { data: groupData } = await supabase
      .from("groups")
      .select(
        "mosque_name, event_date, prayer_time, max_members, visibility, status"
      )
      .eq("id", id)
      .eq("visibility", "public")
      .maybeSingle();

    if (!groupData || groupData.visibility !== "public") {
      return null;
    }

    const { count: memberCount } = await supabase
      .from("group_members")
      .select("user_id", { count: "exact", head: true })
      .eq("group_id", id);

    return {
      mosque_name: String(groupData.mosque_name ?? ""),
      event_date: String(groupData.event_date ?? ""),
      prayer_time: (groupData.prayer_time as PrayerTime) ?? "dhuhr",
      max_members: Number(groupData.max_members ?? 5),
      status: String(groupData.status ?? "active"),
      member_count: typeof memberCount === "number" ? memberCount : null,
    };
  } catch {
    return null;
  }
}

function formatRemainingSeats(remaining: number): string {
  if (remaining <= 0) return "اكتمل العدد";
  if (remaining === 1) return "متبقي مقعد واحد";
  if (remaining === 2) return "متبقي مقعدان";
  return `متبقي ${remaining} مقاعد`;
}

/**
 * Satori lays out words left-to-right even for Arabic scripts.
 * Reversing word order per single-line Arabic phrase produces natural RTL reading order.
 */
function rtl(text: string): string {
  return text.trim().split(/\s+/).reverse().join(" ");
}

function renderGenericCard() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: "center",
        background: "linear-gradient(135deg, #064e3b 0%, #042f2e 55%, #022c22 100%)",
        color: "#ffffff",
        padding: "52px 64px",
        fontFamily: "Cairo, sans-serif",
        position: "relative",
      }}
    >
      {/* Subtle gold inner border */}
      <div
        style={{
          position: "absolute",
          top: 24,
          left: 24,
          right: 24,
          bottom: 24,
          borderRadius: 28,
          border: "2px solid rgba(253, 230, 138, 0.28)",
          display: "flex",
        }}
      />

      {/* Top brand badge */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 26px",
          borderRadius: 999,
          background: "rgba(217, 119, 6, 0.2)",
          border: "1px solid rgba(253, 230, 138, 0.45)",
          color: "#fde68a",
          fontSize: 22,
          fontWeight: 700,
        }}
      >
        <span>{rtl("أربع خصال في يوم واحد")}</span>
      </div>

      {/* Center hero */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 20,
        }}
      >
        <div
          style={{
            fontSize: 96,
            fontWeight: 700,
            color: "#fef3c7",
            lineHeight: 1.1,
            display: "flex",
          }}
        >
          رُبَاعِيَّة
        </div>
        <div
          style={{
            fontSize: 32,
            color: "#d1fae5",
            maxWidth: 880,
            lineHeight: 1.5,
            display: "flex",
          }}
        >
          {rtl("مجموعات صغيرة لإتمام خصال حديث أبي بكر الأربعة في يوم واحد")}
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "row-reverse",
            gap: 14,
            marginTop: 8,
            flexWrap: "wrap",
            justifyContent: "center",
          }}
        >
          {["الصيام", "اتباع الجنازة", "إطعام مسكين", "عيادة مريض"].map((deed) => (
            <div
              key={deed}
              style={{
                display: "flex",
                padding: "10px 22px",
                borderRadius: 999,
                background: "rgba(255, 255, 255, 0.1)",
                border: "1px solid rgba(253, 230, 138, 0.3)",
                color: "#fef3c7",
                fontSize: 22,
                fontWeight: 700,
              }}
            >
              {rtl(deed)}
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fde68a",
          fontSize: 24,
          fontWeight: 700,
          letterSpacing: 1,
        }}
      >
        robaeya.vercel.app
      </div>
    </div>
  );
}

function renderPublicGroupCard(group: PublicOgGroup) {
  const dateLabel = formatArabicShortDate(group.event_date);
  const prayerLabel =
    group.prayer_time === "dhuhr" ? "صلاة الظهر" : "صلاة العصر";
  const active = isGroupDateActive(group.event_date, group.status);
  const remainingSeats =
    active && typeof group.member_count === "number"
      ? Math.max(0, group.max_members - group.member_count)
      : null;

  const isTruncated = group.mosque_name.length > 36;
  const rawMosqueTitle = isTruncated
    ? group.mosque_name.slice(0, 35).trim()
    : group.mosque_name;
  const mosqueTitleDisplay = isTruncated
    ? `… ${rtl(rawMosqueTitle)}`
    : rtl(rawMosqueTitle);
  const mosqueFontSize = rawMosqueTitle.length > 26 ? 50 : 60;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "linear-gradient(135deg, #064e3b 0%, #042f2e 55%, #022c22 100%)",
        color: "#ffffff",
        padding: "48px 64px",
        fontFamily: "Cairo, sans-serif",
        position: "relative",
      }}
    >
      {/* Subtle decorative gold frame */}
      <div
        style={{
          position: "absolute",
          top: 22,
          left: 22,
          right: 22,
          bottom: 22,
          borderRadius: 28,
          border: "2px solid rgba(253, 230, 138, 0.3)",
          display: "flex",
        }}
      />

      {/* Top row: Brand & Tagline (RTL visual order) */}
      <div
        style={{
          display: "flex",
          flexDirection: "row-reverse",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
          }}
        >
          <div
            style={{
              fontSize: 54,
              fontWeight: 700,
              color: "#fef3c7",
              lineHeight: 1.1,
              display: "flex",
            }}
          >
            رُبَاعِيَّة
          </div>
          <div
            style={{
              fontSize: 22,
              color: "#a7f3d0",
              marginTop: 4,
              display: "flex",
            }}
          >
            {rtl("دعوة لمجموعة رُبَاعِيَّة")}
          </div>
        </div>

        {remainingSeats !== null && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "12px 28px",
              borderRadius: 999,
              background:
                remainingSeats > 0
                  ? "rgba(217, 119, 6, 0.28)"
                  : "rgba(255, 255, 255, 0.14)",
              border:
                remainingSeats > 0
                  ? "2px solid #fde68a"
                  : "2px solid rgba(255, 255, 255, 0.3)",
              color: "#fde68a",
              fontSize: 26,
              fontWeight: 700,
            }}
          >
            {rtl(formatRemainingSeats(remainingSeats))}
          </div>
        )}
      </div>

      {/* Main Mosque Name + Date/Prayer pills */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 24,
          width: "100%",
        }}
      >
        <div
          style={{
            fontSize: mosqueFontSize,
            fontWeight: 700,
            color: "#ffffff",
            lineHeight: 1.25,
            textAlign: "right",
            display: "flex",
          }}
        >
          {mosqueTitleDisplay}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "row-reverse",
            alignItems: "center",
            gap: 18,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "12px 26px",
              borderRadius: 18,
              background: "rgba(255, 255, 255, 0.12)",
              border: "1px solid rgba(253, 230, 138, 0.35)",
              color: "#fef3c7",
              fontSize: 28,
              fontWeight: 700,
            }}
          >
            {rtl(dateLabel)}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "12px 26px",
              borderRadius: 18,
              background: "rgba(217, 119, 6, 0.25)",
              border: "1px solid rgba(253, 230, 138, 0.5)",
              color: "#fde68a",
              fontSize: 28,
              fontWeight: 700,
            }}
          >
            {rtl(prayerLabel)}
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div
        style={{
          display: "flex",
          flexDirection: "row-reverse",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          paddingTop: 20,
          borderTop: "1px solid rgba(253, 230, 138, 0.25)",
        }}
      >
        <div
          style={{
            fontSize: 22,
            color: "#a7f3d0",
            display: "flex",
          }}
        >
          {rtl("الصيام • اتباع الجنازة • إطعام مسكين • عيادة مريض")}
        </div>

        <div
          style={{
            fontSize: 24,
            fontWeight: 700,
            color: "#fde68a",
            letterSpacing: 0.5,
            display: "flex",
          }}
        >
          robaeya.vercel.app
        </div>
      </div>
    </div>
  );
}

export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [resolvedParams, fontData] = await Promise.all([
    params.catch(() => ({ id: "" })),
    loadCairoBoldFont(),
  ]);

  const group = resolvedParams.id
    ? await fetchPublicGroupForOg(resolvedParams.id)
    : null;

  const fontOptions = fontData
    ? {
        fonts: [
          {
            name: "Cairo",
            data: fontData,
            style: "normal" as const,
            weight: 700 as const,
          },
        ],
      }
    : {};

  const cacheHeaders = {
    "Cache-Control": fontData
      ? "public, max-age=300, s-maxage=300, stale-while-revalidate=600"
      : "no-store",
  };

  try {
    return new ImageResponse(
      group ? renderPublicGroupCard(group) : renderGenericCard(),
      {
        ...size,
        ...fontOptions,
        headers: cacheHeaders,
      }
    );
  } catch {
    return new ImageResponse(renderGenericCard(), {
      ...size,
      ...fontOptions,
      headers: cacheHeaders,
    });
  }
}
