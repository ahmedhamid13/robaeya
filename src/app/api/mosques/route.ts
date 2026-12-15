import { NextResponse } from "next/server";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/server";
import {
  consumeGooglePlacesQuota,
  getCachedMosques,
  setCachedMosques,
} from "@/lib/google-places-guard";
import type { MosqueOption } from "@/types/database";

interface GooglePlaceItem {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_type?: string;
    osm_id?: number;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    street?: string;
    district?: string;
    city?: string;
    state?: string;
    countrycode?: string;
  };
}

const EXCLUDED_NON_MOSQUE_PATTERN =
  /(كنيسة|كنيسه|كاتدرائية|دير |مار |ماري |القديس|الأنبا|العذراء|معبد|church|cathedral|chapel|monastery|synagogue|temple|جامعة|ميدان|شارع|محطة|موقف|مدرسة|مستشفى|نفق|كوبري)/i;

// Minimal FieldMask to stay in Google Places Essentials/Pro free tier (10,000 free calls/month)
const GOOGLE_FIELD_MASK =
  "places.id,places.displayName,places.formattedAddress,places.location";

function normalizeArabic(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();
}

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchFromGooglePlaces(
  lat: number,
  lng: number,
  radiusKm: number,
  queryText: string,
  countryCode: string
): Promise<{ mosques: MosqueOption[]; usedGoogle: boolean; quotaExceeded?: boolean }> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return { mosques: [], usedGoogle: false };
  }

  const quota = consumeGooglePlacesQuota();
  if (!quota.allowed) {
    console.warn(
      `[Robaeya Cost Guard] Google Places daily limit reached (${quota.used}/${quota.limit}). Falling back to free OSM.`
    );
    return { mosques: [], usedGoogle: false, quotaExceeded: true };
  }

  // Google Places circle radius max is 50,000 meters (50 km)
  const circleRadius = Math.min(Math.max(Math.round(radiusKm * 1000), 1000), 50000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const isTextSearch = Boolean(queryText);
    const endpoint = isTextSearch
      ? "https://places.googleapis.com/v1/places:searchText"
      : "https://places.googleapis.com/v1/places:searchNearby";

    const payload = isTextSearch
      ? {
          textQuery: /(مسجد|جامع|mosque)/i.test(queryText)
            ? queryText
            : `مسجد ${queryText}`,
          includedType: "mosque",
          strictTypeFiltering: true,
          languageCode: "ar",
          regionCode: countryCode,
          maxResultCount: 20,
          locationBias: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: circleRadius,
            },
          },
        }
      : {
          includedTypes: ["mosque"],
          maxResultCount: 20,
          rankPreference: "DISTANCE",
          languageCode: "ar",
          regionCode: countryCode,
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: circleRadius,
            },
          },
        };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": GOOGLE_FIELD_MASK,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[Google Places API Error]", res.status, errText.slice(0, 200));
      return { mosques: [], usedGoogle: false };
    }

    const data = (await res.json()) as { places?: GooglePlaceItem[] };
    const mosques: MosqueOption[] = [];

    for (const p of data.places ?? []) {
      const name = (p.displayName?.text ?? "").trim();
      const pLat = p.location?.latitude;
      const pLng = p.location?.longitude;
      if (!name || pLat === undefined || pLng === undefined) continue;
      if (EXCLUDED_NON_MOSQUE_PATTERN.test(name)) continue;

      mosques.push({
        osmId: `gplace/${p.id ?? `${pLat.toFixed(5)}-${pLng.toFixed(5)}`}`,
        name,
        address: p.formattedAddress?.trim() || null,
        lat: pLat,
        lng: pLng,
      });
    }

    return { mosques, usedGoogle: true };
  } catch {
    return { mosques: [], usedGoogle: false };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromPhotonFallback(
  lat: number,
  lng: number,
  radiusKm: number,
  queryText: string,
  countryCode: string
): Promise<MosqueOption[]> {
  const latDelta = radiusKm / 111.32;
  const lngDelta =
    radiusKm / (111.32 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
  const bbox = `${(lng - lngDelta).toFixed(4)},${(lat - latDelta).toFixed(4)},${(
    lng + lngDelta
  ).toFixed(4)},${(lat + latDelta).toFixed(4)}`;

  const requests = queryText
    ? [{ q: queryText, tag: "amenity:place_of_worship", useBbox: false }]
    : [
        { q: "مسجد", tag: "amenity:place_of_worship", useBbox: true },
        { q: "جامع", tag: "amenity:place_of_worship", useBbox: true },
      ];

  const results: MosqueOption[] = [];

  await Promise.allSettled(
    requests.map(async ({ q, tag, useBbox }) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const bboxParam = useBbox ? `&bbox=${bbox}` : "";
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
          q
        )}&osm_tag=${encodeURIComponent(tag)}&lat=${lat.toFixed(
          5
        )}&lon=${lng.toFixed(5)}&limit=35${bboxParam}`;
        const res = await fetch(url, {
          headers: { "User-Agent": "RobaeyaPWA/1.0" },
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { features?: PhotonFeature[] };
        for (const f of data.features ?? []) {
          const props = f.properties;
          const coords = f.geometry?.coordinates;
          if (!props || !coords || coords.length < 2) continue;
          const name = (props.name ?? "").trim();
          if (!name || name.length < 3 || EXCLUDED_NON_MOSQUE_PATTERN.test(name)) {
            continue;
          }
          const featCountry = (props.countrycode ?? "").trim().toUpperCase();
          if (countryCode && featCountry && featCountry !== countryCode) continue;

          const addr = [props.street, props.district, props.city ?? props.state]
            .filter(Boolean)
            .join("، ");
          results.push({
            osmId: `${props.osm_type ?? "N"}/${
              props.osm_id ?? `${coords[1].toFixed(5)}-${coords[0].toFixed(5)}`
            }`,
            name,
            address: addr || null,
            lat: coords[1],
            lng: coords[0],
          });
        }
      } finally {
        clearTimeout(timer);
      }
    })
  );

  return results;
}

export async function GET(request: Request) {
  // In production, require an authenticated user to prevent unauthenticated bots from burning Google Places quota
  if (!IS_LOCAL_MODE) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: "يجب تسجيل الدخول للبحث عن المساجد." },
        { status: 401 }
      );
    }
  }

  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const rawRadius = Number(searchParams.get("radius") ?? "100000");
  const radiusParam = Number.isFinite(rawRadius) ? rawRadius : 100000;
  const q = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const rawCountry = (searchParams.get("country") ?? "EG")
    .trim()
    .toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : "EG";

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json(
      { error: "إحداثيات الموقع غير صالحة." },
      { status: 400 }
    );
  }

  const maxRadiusKm = Math.min(Math.max(radiusParam / 1000, 5), 300);

  // Round coordinates (~1km grid) for high cache hit rate & minimal Google API spend
  const cacheKey = `${countryCode}:${lat.toFixed(2)}:${lng.toFixed(2)}:${Math.round(
    maxRadiusKm
  )}:${normalizeArabic(q)}`;
  const cached = getCachedMosques(cacheKey);
  if (cached) {
    return NextResponse.json(
      { mosques: cached, source: "cache" },
      {
        headers: {
          "Cache-Control": "public, s-maxage=600, stale-while-revalidate=600",
        },
      }
    );
  }

  // Primary: Google Places API (New) protected by strict daily quota
  const googleRes = await fetchFromGooglePlaces(
    lat,
    lng,
    maxRadiusKm,
    q,
    countryCode
  );

  // Fallback to free OSM Photon only if Google didn't return results or daily cap was reached
  const fallbackMosques =
    !googleRes.usedGoogle || googleRes.mosques.length === 0
      ? await fetchFromPhotonFallback(lat, lng, maxRadiusKm, q, countryCode)
      : [];

  const combined = [...googleRes.mosques, ...fallbackMosques];
  const seen = new Set<string>();
  const mosques: MosqueOption[] = [];
  const qNorm = normalizeArabic(q);

  for (const m of combined) {
    if (!qNorm && distanceKm(lat, lng, m.lat, m.lng) > maxRadiusKm) {
      continue;
    }
    const key = `${normalizeArabic(m.name)}-${m.lat.toFixed(3)}-${m.lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    mosques.push(m);
  }

  mosques.sort((a, b) => {
    const distA = (a.lat - lat) ** 2 + (a.lng - lng) ** 2;
    const distB = (b.lat - lat) ** 2 + (b.lng - lng) ** 2;
    return distA - distB;
  });

  const finalMosques = mosques.slice(0, 100);
  if (finalMosques.length > 0) {
    setCachedMosques(cacheKey, finalMosques);
  }

  return NextResponse.json(
    {
      mosques: finalMosques,
      source: googleRes.usedGoogle ? "google" : "osm",
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=600",
      },
    }
  );
}
