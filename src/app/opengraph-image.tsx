import { ImageResponse } from "next/og";

export const alt = "رُبَاعِيَّة — أربع خصال في يوم واحد";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

let cachedCairoFont: ArrayBuffer | null = null;
let inFlightFontPromise: Promise<ArrayBuffer | null> | null = null;
let fontFailureCooldownUntil = 0;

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

function rtl(text: string): string {
  return text.trim().split(/\s+/).reverse().join(" ");
}

export default async function Image() {
  const fontData = await loadCairoBoldFont();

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

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "center",
          background:
            "linear-gradient(135deg, #064e3b 0%, #042f2e 55%, #022c22 100%)",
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
            border: "2px solid rgba(253, 230, 138, 0.3)",
            display: "flex",
          }}
        />

        {/* Top pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            padding: "10px 28px",
            borderRadius: 999,
            background: "rgba(217, 119, 6, 0.22)",
            border: "1px solid rgba(253, 230, 138, 0.48)",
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
            gap: 20,
          }}
        >
          <div
            style={{
              fontSize: 104,
              fontWeight: 700,
              color: "#fef3c7",
              lineHeight: 1.08,
              display: "flex",
            }}
          >
            رُبَاعِيَّة
          </div>
          <div
            style={{
              fontSize: 30,
              color: "#d1fae5",
              display: "flex",
            }}
          >
            {rtl("مجموعات صغيرة تجتمع لإحياء حديث أبي بكر الصديق")}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "row-reverse",
              gap: 14,
              marginTop: 8,
            }}
          >
            {["الصيام", "اتباع الجنازة", "إطعام مسكين", "عيادة مريض"].map(
              (deed) => (
                <div
                  key={deed}
                  style={{
                    display: "flex",
                    padding: "10px 22px",
                    borderRadius: 999,
                    background: "rgba(255, 255, 255, 0.1)",
                    border: "1px solid rgba(253, 230, 138, 0.32)",
                    color: "#fef3c7",
                    fontSize: 22,
                    fontWeight: 700,
                  }}
                >
                  {rtl(deed)}
                </div>
              )
            )}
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
    ),
    {
      ...size,
      ...fontOptions,
      headers: {
        "Cache-Control": fontData
          ? "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400"
          : "no-store",
      },
    }
  );
}
