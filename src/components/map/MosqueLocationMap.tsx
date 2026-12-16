"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ExternalLink, MapPin } from "lucide-react";

interface MosqueLocationMapProps {
  mosqueName: string;
  lat: number;
  lng: number;
  googleMapsUrl: string;
}

/**
 * 100% free interactive MapLibre + OpenFreeMap preview for a group's mosque.
 * Makes ZERO Google API calls.
 */
export function MosqueLocationMap({
  mosqueName,
  lat,
  lng,
  googleMapsUrl,
}: MosqueLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const [mapFailed, setMapFailed] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let cancelled = false;
    try {
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

      const deviceMemory = (navigator as Navigator & { deviceMemory?: number })
        .deviceMemory;
      const maxDpr = deviceMemory && deviceMemory <= 2 ? 1.5 : 2;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [lng, lat],
        zoom: 15.2,
        pixelRatio: Math.min(window.devicePixelRatio || 1, maxDpr),
        maxTileCacheSize: 10,
        maxTileCacheZoomLevels: 2,
        fadeDuration: 0,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });

      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        "top-left"
      );

      map.on("error", () => {
        if (!cancelled && !map.isStyleLoaded()) {
          setMapFailed(true);
        }
      });

      const el = document.createElement("div");
      el.className =
        "flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-emerald-800 text-amber-300 shadow-lg ring-4 ring-emerald-700/25";
      el.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>`;

      markerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([lng, lat])
        .addTo(map);
      mapRef.current = map;

      return () => {
        cancelled = true;
        markerRef.current?.remove();
        markerRef.current = null;
        map.remove();
        mapRef.current = null;
      };
    } catch {
      const timer = setTimeout(() => setMapFailed(true), 0);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    markerRef.current.setLngLat([lng, lat]);
    mapRef.current.jumpTo({ center: [lng, lat] });
  }, [lat, lng]);

  if (mapFailed) {
    return (
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4">
        <div className="flex items-center gap-2 text-xs font-bold text-stone-700">
          <MapPin className="h-4 w-4 text-emerald-700" />
          <span>{mosqueName}</span>
        </div>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>فتح في جوجل ماب</span>
        </a>
      </div>
    );
  }

  return (
    <div className="relative mt-4 overflow-hidden rounded-2xl border border-stone-200/90 bg-stone-100">
      <div ref={containerRef} className="h-[200px] w-full sm:h-[220px]" />

      {/* Mosque name pill */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex max-w-[70%] items-center gap-1.5 rounded-xl bg-white/95 px-2.5 py-1.5 text-xs font-extrabold text-emerald-950 shadow-sm">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
        <span className="truncate">{mosqueName}</span>
      </div>

      {/* Floating Directions Button */}
      <a
        href={googleMapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-2.5 left-2.5 z-10 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white shadow-md transition hover:bg-emerald-900"
      >
        <ExternalLink className="h-3.5 w-3.5" />
        <span>الاتجاهات في جوجل ماب</span>
      </a>
    </div>
  );
}
