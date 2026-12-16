"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { DEFAULT_COUNTRY_CODE, getCountryByCode } from "@/lib/countries";
import { formatDistanceKm, haversineKm, normalizeArabic } from "@/lib/format";
import type { MosqueOption } from "@/types/database";

const MARKER_DOT_SELECTED_CLASS =
  "flex items-center justify-center rounded-full border-2 shadow-md transition-transform duration-150 h-10 w-10 border-white bg-amber-600 text-white ring-4 ring-amber-500/35 scale-105";
const MARKER_DOT_DEFAULT_CLASS =
  "flex items-center justify-center rounded-full border-2 shadow-md transition-transform duration-150 h-8 w-8 border-white bg-emerald-800 text-white hover:scale-110";

interface MosquePickerMapProps {
  countryCode?: string;
  selectedMosque: MosqueOption | null;
  onSelectMosque: (mosque: MosqueOption) => void;
}

export function MosquePickerMap({
  countryCode = DEFAULT_COUNTRY_CODE,
  selectedMosque,
  onSelectMosque,
}: MosquePickerMapProps) {
  const country = getCountryByCode(countryCode);
  const defaultCenter = country.center;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersMapRef = useRef<
    Map<
      string,
      {
        marker: maplibregl.Marker;
        wrapper: HTMLButtonElement;
        dot: HTMLSpanElement;
      }
    >
  >(new Map());
  const fetchAbortRef = useRef<AbortController | null>(null);
  const lastFetchedRadiusRef = useRef<number>(100);
  const radiusKmRef = useRef<number>(100);
  const mountedRef = useRef<boolean>(true);
  const hadQueryRef = useRef<boolean>(false);

  const [mosques, setMosques] = useState<MosqueOption[]>([]);
  const [tileMosques, setTileMosques] = useState<MosqueOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterText, setFilterText] = useState("");
  const [radiusKm, setRadiusKm] = useState(100);
  const [centerMoved, setCenterMoved] = useState(false);
  const [refCoords, setRefCoords] = useState(defaultCenter);

  const fetchMosquesAt = useCallback(
    async (lat: number, lng: number, q = "", customRadiusKm = 100) => {
      fetchAbortRef.current?.abort();
      const controller = new AbortController();
      fetchAbortRef.current = controller;
      lastFetchedRadiusRef.current = customRadiusKm;
      setRefCoords({ lat, lng });

      setLoading(true);
      setError(null);
      setCenterMoved(false);
      try {
        const queryPart = q.trim() ? `&q=${encodeURIComponent(q.trim())}` : "";
        // Round to 2 decimals (~1km grid) for high CDN edge-cache hit rate
        const res = await fetch(
          `/api/mosques?lat=${lat.toFixed(2)}&lng=${lng.toFixed(2)}&radius=${
            customRadiusKm * 1000
          }&country=${encodeURIComponent(country.code)}${queryPart}`,
          { signal: controller.signal }
        );
        const data = (await res.json()) as {
          mosques?: MosqueOption[];
          error?: string;
        };
        if (!res.ok) {
          setError(data.error ?? "تعذر تحميل المساجد في هذه المنطقة.");
          return;
        }
        setMosques(data.mosques ?? []);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("حدث خطأ في الاتصال أثناء البحث عن المساجد.");
      } finally {
        if (fetchAbortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [country.code]
  );

  // Initialize MapLibre
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    let unmounted = false;
    let map: maplibregl.Map | null = null;
    const markersMap = markersMapRef.current;

    try {
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

      const deviceMemory = (navigator as Navigator & { deviceMemory?: number })
        .deviceMemory;
      const maxDpr = deviceMemory && deviceMemory <= 2 ? 1.5 : 2;

      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [defaultCenter.lng, defaultCenter.lat],
        zoom: 13.5,
        pixelRatio: Math.min(window.devicePixelRatio || 1, maxDpr),
        maxTileCacheSize: 20,
        maxTileCacheZoomLevels: 2,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });

      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        "top-left"
      );

      map.on("dragend", () => {
        if (!unmounted) setCenterMoved(true);
      });

    // Also extract mosque POIs directly from rendered OpenFreeMap vector tiles (filtered to POI layers)
    const extractTileMosques = () => {
      try {
        if (!map) return;
        const poiLayers = (map.getStyle()?.layers ?? [])
          .filter((l) => l.type === "symbol" && /poi|place|religion/i.test(l.id))
          .map((l) => l.id);
        const rendered =
          poiLayers.length > 0
            ? map.queryRenderedFeatures({ layers: poiLayers })
            : [];
        const excluded =
          /(كنيسة|كنيسه|كاتدرائية|دير |مار |القديس|العذراء|معبد|church|cathedral|synagogue|temple)/i;
        const found: MosqueOption[] = [];
        const seen = new Set<string>();

        for (const f of rendered) {
          const props = f.properties as Record<string, unknown> | undefined;
          if (!props) continue;
          const cls = String(props.class ?? "");
          const sub = String(props.subclass ?? "");
          const name = String(props["name:ar"] ?? props.name ?? "").trim();
          if (!name || name.length < 3 || excluded.test(name)) continue;

          const isMosqueTile =
            sub === "mosque" ||
            sub === "muslim" ||
            (cls === "place_of_worship" &&
              /(مسجد|جامع|زاوية|مصلى|mosque|masjid)/i.test(name));

          if (!isMosqueTile) continue;
          if (f.geometry.type !== "Point") continue;

          const [lng, lat] = f.geometry.coordinates;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          const key = `${name.toLowerCase()}-${lat.toFixed(3)}-${lng.toFixed(3)}`;
          if (seen.has(key)) continue;
          seen.add(key);

          found.push({
            osmId: `tile/${f.id ?? key}`,
            name,
            address: null,
            lat,
            lng,
          });
        }

        if (found.length > 0) {
          setTileMosques((prev) => {
            if (
              prev.length === found.length &&
              prev.every((p, idx) => p.osmId === found[idx]?.osmId)
            ) {
              return prev;
            }
            return found;
          });
        }
      } catch {
        // Ignore if style is still loading
      }
    };

      map.on("idle", extractTileMosques);

      mapRef.current = map;

      // Try user's geolocation first; fallback to user's country center
      if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (unmounted) return;
            const { latitude, longitude } = pos.coords;
            mapRef.current?.easeTo({
              center: [longitude, latitude],
              zoom: 14.2,
              duration: 350,
              essential: true,
            });
            void fetchMosquesAt(latitude, longitude);
          },
          () => {
            if (unmounted) return;
            void fetchMosquesAt(defaultCenter.lat, defaultCenter.lng);
          },
          { timeout: 6000, maximumAge: 60000 }
        );
      } else {
        void Promise.resolve().then(() => {
          if (!unmounted) void fetchMosquesAt(defaultCenter.lat, defaultCenter.lng);
        });
      }
    } catch {
      void Promise.resolve().then(() => {
        if (!unmounted) void fetchMosquesAt(defaultCenter.lat, defaultCenter.lng);
      });
    }

    return () => {
      unmounted = true;
      mountedRef.current = false;
      fetchAbortRef.current?.abort();
      markersMap.forEach((entry) => entry.marker.remove());
      markersMap.clear();
      map?.remove();
      mapRef.current = null;
    };
  }, [fetchMosquesAt, defaultCenter.lat, defaultCenter.lng]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    radiusKmRef.current = radiusKm;
  }, [radiusKm]);

  // Debounced live server search when typing (or restoring nearby when cleared)
  useEffect(() => {
    const trimmed = filterText.trim();
    if (trimmed.length === 1) return;
    if (trimmed.length === 0 && !hadQueryRef.current) return;

    const timer = setTimeout(() => {
      hadQueryRef.current = trimmed.length >= 2;
      const center = mapRef.current?.getCenter();
      const lat = center?.lat ?? defaultCenter.lat;
      const lng = center?.lng ?? defaultCenter.lng;
      void fetchMosquesAt(lat, lng, trimmed, radiusKmRef.current);
    }, 600);

    return () => clearTimeout(timer);
  }, [filterText, fetchMosquesAt, defaultCenter.lat, defaultCenter.lng]);

  const filteredMosques = useMemo(() => {
    // Merge server mosques + rendered vector-tile mosques (deduplicated)
    const seen = new Set<string>();
    const merged: MosqueOption[] = [];
    for (const m of [...mosques, ...tileMosques]) {
      const key = `${normalizeArabic(m.name)}-${m.lat.toFixed(3)}-${m.lng.toFixed(3)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(m);
    }

    const q = normalizeArabic(filterText);
    const list = !q
      ? merged
      : merged.filter((m) => {
          const hay = normalizeArabic(`${m.name} ${m.address ?? ""}`);
          return q
            .split(/\s+/)
            .filter(Boolean)
            .every((tok) => hay.includes(tok));
        });
    // Always keep the selected mosque visible even if the user pans elsewhere
    if (
      selectedMosque &&
      !q &&
      !list.some((m) => m.osmId === selectedMosque.osmId)
    ) {
      return [selectedMosque, ...list];
    }
    return list;
  }, [mosques, tileMosques, filterText, selectedMosque]);

  // Diff-sync mosque markers on the map (only add/remove changed mosques)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Cap rendered DOM markers to nearest 50 (always preserving selectedMosque) to save GPU compositing layers
    const visibleMosques = filteredMosques.slice(0, 50);
    if (
      selectedMosque &&
      !visibleMosques.some((m) => m.osmId === selectedMosque.osmId)
    ) {
      visibleMosques.push(selectedMosque);
    }

    const nextIds = new Set(visibleMosques.map((m) => m.osmId));

    // Remove stale markers
    for (const [id, entry] of markersMapRef.current.entries()) {
      if (!nextIds.has(id)) {
        entry.marker.remove();
        markersMapRef.current.delete(id);
      }
    }

    // Add newly visible markers
    for (const mosque of visibleMosques) {
      if (markersMapRef.current.has(mosque.osmId)) continue;

      // Outer wrapper MUST NOT have CSS transform/transition so MapLibre's translate() never glitches
      const wrapper = document.createElement("button");
      wrapper.type = "button";
      wrapper.title = mosque.name;
      wrapper.style.cursor = "pointer";
      wrapper.style.padding = "4px";
      wrapper.style.background = "transparent";
      wrapper.style.border = "none";
      wrapper.style.zIndex = "10";

      const dot = document.createElement("span");
      dot.className = MARKER_DOT_DEFAULT_CLASS;
      dot.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>`;
      wrapper.appendChild(dot);

      wrapper.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onSelectMosque(mosque);
        map.easeTo({
          center: [mosque.lng, mosque.lat],
          zoom: Math.max(map.getZoom(), 14),
          duration: 300,
          essential: true,
        });
      });

      const marker = new maplibregl.Marker({
        element: wrapper,
        anchor: "center",
      })
        .setLngLat([mosque.lng, mosque.lat])
        .addTo(map);

      markersMapRef.current.set(mosque.osmId, { marker, wrapper, dot });
    }
  }, [filteredMosques, onSelectMosque, selectedMosque]);

  // Update selected marker highlight in-place without rebuilding DOM markers
  useEffect(() => {
    const selectedId = selectedMosque?.osmId ?? null;
    for (const [id, entry] of markersMapRef.current.entries()) {
      const isSelected = id === selectedId;
      entry.wrapper.style.zIndex = isSelected ? "20" : "10";
      entry.dot.className = isSelected
        ? MARKER_DOT_SELECTED_CLASS
        : MARKER_DOT_DEFAULT_CLASS;
    }
  }, [selectedMosque, filteredMosques]);

  const handleLocateMe = () => {
    if (!("geolocation" in navigator)) {
      setError("المتصفح لا يدعم تحديد الموقع الجغرافي.");
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current) return;
        const { latitude, longitude } = pos.coords;
        mapRef.current?.flyTo({
          center: [longitude, latitude],
          zoom: 14.5,
          essential: true,
        });
        void fetchMosquesAt(latitude, longitude, filterText, radiusKmRef.current);
        setLocating(false);
      },
      () => {
        if (!mountedRef.current) return;
        setError("يرجى السماح بالوصول إلى الموقع أو حرّك الخريطة يدوياً.");
        setLocating(false);
      },
      { timeout: 8000 }
    );
  };

  const handleSearchCurrentArea = () => {
    const center = mapRef.current?.getCenter();
    if (!center) return;
    void fetchMosquesAt(center.lat, center.lng, filterText, radiusKm);
  };

  return (
    <div className="space-y-3">
      {/* Search & Locate controls */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="ابحث باسم المسجد في بلدك..."
            className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white py-2 pr-10 pl-9 text-sm text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText("")}
              aria-label="مسح البحث"
              className="absolute top-1/2 left-2.5 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-stone-200/70 hover:text-stone-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Crosshair className="h-4 w-4" />
          )}
          <span>موقعي</span>
        </button>
      </div>

      {/* Radius slider (5 to 300 km) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-stone-700">
            نطاق البحث: <span className="text-emerald-800">{radiusKm} كم</span>
          </span>
          <input
            type="range"
            min={5}
            max={300}
            step={5}
            value={radiusKm}
            onChange={(e) => {
              const next = Number(e.target.value);
              setRadiusKm(next);
            }}
            onPointerUp={() => {
              if (radiusKm === lastFetchedRadiusRef.current) return;
              const c = mapRef.current?.getCenter();
              void fetchMosquesAt(
                c?.lat ?? defaultCenter.lat,
                c?.lng ?? defaultCenter.lng,
                filterText,
                radiusKm
              );
            }}
            onKeyUp={() => {
              if (radiusKm === lastFetchedRadiusRef.current) return;
              const c = mapRef.current?.getCenter();
              void fetchMosquesAt(
                c?.lat ?? defaultCenter.lat,
                c?.lng ?? defaultCenter.lng,
                filterText,
                radiusKm
              );
            }}
            aria-label="نطاق البحث عن المساجد بالكيلومتر"
            className="h-1.5 w-28 cursor-pointer accent-emerald-800 sm:w-36"
          />
        </div>
        <div className="flex items-center gap-1">
          {[25, 100, 200, 300].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setRadiusKm(preset);
                const c = mapRef.current?.getCenter();
                void fetchMosquesAt(
                  c?.lat ?? defaultCenter.lat,
                  c?.lng ?? defaultCenter.lng,
                  filterText,
                  preset
                );
              }}
              className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                radiusKm === preset
                  ? "bg-emerald-800 text-white"
                  : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
              }`}
            >
              {preset} كم
            </button>
          ))}
        </div>
      </div>

      {/* Map canvas */}
      <div className="relative overflow-hidden rounded-2xl border border-stone-200 bg-stone-100 shadow-xs">
        <div ref={mapContainerRef} className="h-[320px] w-full sm:h-[360px]" />

        {/* Search this area floating pill */}
        {centerMoved && !loading && (
          <button
            type="button"
            onClick={handleSearchCurrentArea}
            className="absolute top-3 right-1/2 z-10 inline-flex translate-x-1/2 items-center gap-1.5 rounded-full bg-emerald-800 px-4 py-2 text-xs font-bold text-white shadow-lg transition hover:bg-emerald-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ابحث عن مساجد في هذه المنطقة</span>
          </button>
        )}

        {/* Loading indicator */}
        {loading && (
          <div className="absolute top-3 right-1/2 z-10 inline-flex translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs font-bold text-emerald-900 shadow-md">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />
            <span>جاري جلب المساجد...</span>
          </div>
        )}

        {/* Floating Locate-Me button inside map corner (Google Maps feel) */}
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          title="الانتقال لموقعي الحالي"
          className="absolute bottom-3 left-3 z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-white/95 text-emerald-800 shadow-md ring-1 ring-stone-200/80 transition hover:bg-emerald-50 disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Crosshair className="h-4 w-4" />
          )}
        </button>

        {/* Mosque-only helper badge (top-right so it never overlaps bottom-right OSM attribution) */}
        <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-stone-700 shadow-xs">
          مساجد {country.nameAr} فقط ({filteredMosques.length} مسجد)
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
          {error}
        </div>
      )}

      {/* Selected Mosque Confirmation Card */}
      {selectedMosque ? (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/80 p-3.5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-emerald-800">
              المسجد المختار لصلاة الجنازة
            </p>
            <p className="truncate text-sm font-extrabold text-emerald-950">
              {selectedMosque.name}
            </p>
            {selectedMosque.address && (
              <p className="mt-0.5 truncate text-xs text-stone-600">
                {selectedMosque.address}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-3.5 text-center text-xs text-stone-500">
          اختر مسجداً من الخريطة أو من القائمة أدناه (الاختيار مقتصر على المساجد فقط)
        </div>
      )}

      {/* Scrollable quick-select list of mosques in view (great for mobile) */}
      {filteredMosques.length > 0 && (
        <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-2">
          {filteredMosques.slice(0, 60).map((mosque) => {
            const active = selectedMosque?.osmId === mosque.osmId;
            return (
              <button
                key={mosque.osmId}
                type="button"
                onClick={() => {
                  onSelectMosque(mosque);
                  const map = mapRef.current;
                  if (map) {
                    map.easeTo({
                      center: [mosque.lng, mosque.lat],
                      zoom: Math.max(map.getZoom(), 14.5),
                      duration: 350,
                      essential: true,
                    });
                  }
                }}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-right transition ${
                  active
                    ? "bg-emerald-800 text-white"
                    : "hover:bg-stone-100 text-stone-800"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <MapPin
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-amber-300" : "text-emerald-700"
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{mosque.name}</p>
                    {mosque.address && (
                      <p
                        className={`truncate text-[11px] ${
                          active ? "text-emerald-100" : "text-stone-500"
                        }`}
                      >
                        {mosque.address}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {formatDistanceKm(
                      haversineKm(
                        refCoords.lat,
                        refCoords.lng,
                        mosque.lat,
                        mosque.lng
                      )
                    )}
                  </span>
                  {active && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-emerald-950">
                      مختار
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
