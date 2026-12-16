let cachedCairoFont: ArrayBuffer | null = null;
let inFlightFontPromise: Promise<ArrayBuffer | null> | null = null;
let fontFailureCooldownUntil = 0;

/**
 * Shared singleton loader for Cairo Bold TTF used across all OpenGraph image routes.
 * Prevents duplicate ArrayBuffer retention in warm Node/serverless instances.
 */
export async function loadCairoBoldFont(): Promise<ArrayBuffer | null> {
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
