"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown,
  Award,
  Calendar,
  ChevronDown,
  Clock,
  Crosshair,
  KeyRound,
  Loader2,
  MapPin,
  PlusCircle,
  Search,
  SlidersHorizontal,
  Star,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/client";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import type { NearbyGroupItem, PrayerTime } from "@/types/database";
import {
  formatArabicShortDate,
  formatCompletedScore,
  formatDistanceKm,
  formatPrayerTime,
  getCairoDateOffsetISO,
  getCairoTodayISO,
  normalizeArabic,
  translateError,
} from "@/lib/format";

const DEFAULT_COORDS = IS_LOCAL_MODE
  ? { lat: 31.2016, lng: 29.9032 } // Alexandria default in local mode
  : { lat: 30.0444, lng: 31.2357 }; // Cairo fallback
const DEFAULT_CITY_LABEL = IS_LOCAL_MODE ? "الإسكندرية" : "القاهرة";
const RADIUS_PRESETS = [15, 50, 100, 200, 300];

interface NearbyGroupsClientProps {
  isAuthenticated: boolean;
  activeGroupCount: number;
}

export function NearbyGroupsClient({
  isAuthenticated,
  activeGroupCount,
}: NearbyGroupsClientProps) {
  const router = useRouter();
  const mountedRef = useRef(true);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(
    DEFAULT_COORDS
  );
  const [coordsReady, setCoordsReady] = useState(false);
  const [locationLabel, setLocationLabel] = useState<string>(
    `${DEFAULT_CITY_LABEL} (جاري تحديد موقعك...)`
  );
  const [radiusKm, setRadiusKm] = useState<number>(15);
  const [draftRadiusKm, setDraftRadiusKm] = useState<number>(15);
  const [groups, setGroups] = useState<NearbyGroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Private invite code join state
  const [codeDrawerOpen, setCodeDrawerOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [confirmCodeOpen, setConfirmCodeOpen] = useState(false);
  const [joiningCode, setJoiningCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  // Rich client-side filters & sorting
  const [searchText, setSearchText] = useState("");
  const [prayerFilter, setPrayerFilter] = useState<"all" | PrayerTime>("all");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "tomorrow" | "custom">("all");
  const [customDate, setCustomDate] = useState("");
  const [sortBy, setSortBy] = useState<"distance" | "date" | "seats">("distance");
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const todayISO = getCairoTodayISO();
  const tomorrowISO = getCairoDateOffsetISO(1);

  const activeFilterCount =
    (searchText.trim() ? 1 : 0) +
    (prayerFilter !== "all" ? 1 : 0) +
    (dateFilter !== "all" ? 1 : 0) +
    (sortBy !== "distance" ? 1 : 0);

  const clearAllFilters = () => {
    setSearchText("");
    setPrayerFilter("all");
    setDateFilter("all");
    setCustomDate("");
    setSortBy("distance");
  };

  const filteredGroups = useMemo(() => {
    const qNorm = normalizeArabic(searchText);
    const list = groups.filter((g) => {
      if (prayerFilter !== "all" && g.prayer_time !== prayerFilter) {
        return false;
      }
      if (dateFilter === "today" && g.event_date !== todayISO) {
        return false;
      }
      if (dateFilter === "tomorrow" && g.event_date !== tomorrowISO) {
        return false;
      }
      if (dateFilter === "custom" && customDate && g.event_date !== customDate) {
        return false;
      }
      if (qNorm) {
        const hay = normalizeArabic(
          `${g.mosque_name} ${g.mosque_address ?? ""} ${g.description ?? ""}`
        );
        const matches = qNorm
          .split(/\s+/)
          .filter(Boolean)
          .every((tok) => hay.includes(tok));
        if (!matches) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "date") {
        return (
          a.event_date.localeCompare(b.event_date) ||
          (a.prayer_time === b.prayer_time ? 0 : a.prayer_time === "dhuhr" ? -1 : 1) ||
          a.distance_km - b.distance_km
        );
      }
      if (sortBy === "seats") {
        const seatsA = a.max_members - Number(a.member_count);
        const seatsB = b.max_members - Number(b.member_count);
        return seatsB - seatsA || a.distance_km - b.distance_km;
      }
      return a.distance_km - b.distance_km || a.event_date.localeCompare(b.event_date);
    });
  }, [
    groups,
    searchText,
    prayerFilter,
    dateFilter,
    customDate,
    sortBy,
    todayISO,
    tomorrowISO,
  ]);

  const requestLocation = useCallback(() => {
    setLocationLabel("جاري تحديد موقعك...");
    if (!("geolocation" in navigator)) {
      setCoords(DEFAULT_COORDS);
      setLocationLabel(`${DEFAULT_CITY_LABEL} (الموقع الافتراضي)`);
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current) return;
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        try {
          window.sessionStorage.setItem(
            "robaeya_last_coords",
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage errors
        }
        setLoading(true);
        setCoords(next);
        setLocationLabel("حسب موقعك الحالي");
      },
      () => {
        if (!mountedRef.current) return;
        try {
          window.sessionStorage.removeItem("robaeya_last_coords");
        } catch {
          // Ignore storage errors
        }
        setCoords((prev) => {
          if (
            prev.lat === DEFAULT_COORDS.lat &&
            prev.lng === DEFAULT_COORDS.lng
          ) {
            setLoading(false);
            return prev;
          }
          return DEFAULT_COORDS;
        });
        setLocationLabel(`${DEFAULT_CITY_LABEL} (لم يتم السماح بالموقع)`);
      },
      { timeout: 7000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const COORDS_CACHE_KEY = "robaeya_last_coords";
    let usedCache = false;
    try {
      const raw = window.sessionStorage.getItem(COORDS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { lat?: number; lng?: number };
        if (
          typeof parsed.lat === "number" &&
          typeof parsed.lng === "number" &&
          Number.isFinite(parsed.lat) &&
          Number.isFinite(parsed.lng)
        ) {
          usedCache = true;
          const cachedLat = parsed.lat;
          const cachedLng = parsed.lng;
          setTimeout(() => {
            if (!mountedRef.current) return;
            setCoords({ lat: cachedLat, lng: cachedLng });
            setLocationLabel("حسب موقعك الحالي");
            setCoordsReady(true);
          }, 0);
        }
      }
    } catch {
      // Ignore storage errors
    }

    if (!("geolocation" in navigator)) {
      const timer = setTimeout(() => {
        if (mountedRef.current) {
          setLocationLabel(`${DEFAULT_CITY_LABEL} (الموقع الافتراضي)`);
          setCoordsReady(true);
        }
      }, 0);
      return () => {
        mountedRef.current = false;
        clearTimeout(timer);
      };
    }

    // Wait briefly (450ms) for fast GPS resolution before querying with DEFAULT_COORDS
    // so we avoid firing a wasted PostGIS spatial query that gets immediately aborted.
    const fallbackTimer = usedCache
      ? null
      : setTimeout(() => {
          if (mountedRef.current) setCoordsReady(true);
        }, 450);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current) return;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        try {
          window.sessionStorage.setItem(
            COORDS_CACHE_KEY,
            JSON.stringify({ lat: nextLat, lng: nextLng })
          );
        } catch {
          // Ignore storage quota errors
        }
        setCoords((prev) =>
          Math.abs(prev.lat - nextLat) > 0.001 ||
          Math.abs(prev.lng - nextLng) > 0.001
            ? { lat: nextLat, lng: nextLng }
            : prev
        );
        setLocationLabel("حسب موقعك الحالي");
        setCoordsReady(true);
      },
      (err) => {
        if (!mountedRef.current) return;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        if (err.code === err.PERMISSION_DENIED) {
          try {
            window.sessionStorage.removeItem(COORDS_CACHE_KEY);
          } catch {
            // Ignore storage errors
          }
          setCoords(DEFAULT_COORDS);
          setLocationLabel(`${DEFAULT_CITY_LABEL} (لم يتم السماح بالموقع)`);
        } else if (!usedCache) {
          setLocationLabel(`${DEFAULT_CITY_LABEL} (لم يتم السماح بالموقع)`);
        }
        setCoordsReady(true);
      },
      { timeout: 7000, maximumAge: 60000 }
    );
    return () => {
      mountedRef.current = false;
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, []);

  useEffect(() => {
    if (!coordsReady) return;
    let cancelled = false;
    const controller = new AbortController();

    const load = async () => {
      try {
        if (IS_LOCAL_MODE) {
          const res = await fetch(
            `/api/local/groups?lat=${coords.lat}&lng=${coords.lng}&radius=${radiusKm}`,
            { signal: controller.signal }
          );
          const data = (await res.json()) as {
            groups?: NearbyGroupItem[];
            error?: string;
          };
          if (cancelled) return;
          if (!res.ok) {
            setError(data.error ?? "تعذر تحميل المجموعات القريبة.");
            setGroups([]);
            return;
          }
          setError(null);
          setGroups(data.groups ?? []);
          return;
        }

        const supabase = createClient();
        const { data, error: rpcError } = await supabase
          .rpc("get_nearby_groups", {
            p_lat: coords.lat,
            p_lng: coords.lng,
            p_radius_km: radiusKm,
          })
          .abortSignal(controller.signal);

        if (cancelled) return;
        if (rpcError) {
          setError("تعذر تحميل المجموعات القريبة. تأكد من إعداد قاعدة البيانات.");
          setGroups([]);
          return;
        }
        setError(null);
        setGroups((data as NearbyGroupItem[]) ?? []);
      } catch (err) {
        if (!cancelled && !(err instanceof DOMException && err.name === "AbortError")) {
          setError("حدث خطأ في الاتصال بالخادم.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [coords, coordsReady, radiusKm]);

  const handleRequestJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteCode.trim().toUpperCase();
    if (!cleaned) return;

    if (!isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/join?code=${cleaned}`)}`);
      return;
    }

    setCodeError(null);
    setConfirmCodeOpen(true);
  };

  const handleConfirmJoinByCode = async () => {
    const cleaned = inviteCode.trim().toUpperCase();
    if (!cleaned) return;

    setJoiningCode(true);
    setCodeError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "join",
            groupId: null,
            inviteCode: cleaned,
          }),
        });
        const data = (await res.json()) as { groupId?: string; error?: string };
        if (!res.ok || !data.groupId) {
          setCodeError(data.error ?? "كود الدعوة غير صحيح.");
          setConfirmCodeOpen(false);
          return;
        }
        setConfirmCodeOpen(false);
        router.push(`/groups/${data.groupId}`);
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { data: groupId, error: joinError } = await supabase.rpc(
        "join_robaeya_group",
        {
          p_group_id: null,
          p_invite_code: cleaned,
        }
      );

      if (joinError) {
        setCodeError(translateError(joinError.message));
        setConfirmCodeOpen(false);
        return;
      }

      setConfirmCodeOpen(false);
      router.push(`/groups/${groupId}`);
    } catch {
      setCodeError("تعذر الانضمام بالكود. حاول مرة أخرى.");
      setConfirmCodeOpen(false);
    } finally {
      setJoiningCode(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Active groups banner */}
      {activeGroupCount > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-extrabold text-emerald-950">
              لديك {activeGroupCount} من ٣ مجموعات نشطة حالياً
            </p>
            <p className="text-xs text-emerald-800">
              {activeGroupCount >= 3
                ? "وصلت للحد الأقصى للمجموعات النشطة في أيام مختلفة."
                : "يمكنك الانضمام أو إنشاء مجموعة أخرى في يوم مختلف غير محجوز."}
            </p>
          </div>
          <Link
            href="/my-group"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
          >
            عرض مجموعاتي
          </Link>
        </div>
      )}

      {/* Compact Collapsible Join Private Group by Code Bar (saves vertical space on mobile) */}
      <div className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs">
        <button
          type="button"
          aria-expanded={codeDrawerOpen}
          onClick={() => setCodeDrawerOpen((v) => !v)}
          className="flex min-h-[50px] w-full items-center justify-between gap-2 px-4 py-3 text-right transition hover:bg-stone-50"
        >
          <span className="flex items-center gap-2 text-sm font-bold text-stone-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <KeyRound className="h-4 w-4" />
            </span>
            <span>لديك كود لمجموعة مقفولة؟</span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
            <span>{codeDrawerOpen ? "إخفاء" : "أدخل الكود"}</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                codeDrawerOpen ? "rotate-180" : ""
              }`}
            />
          </span>
        </button>

        {codeDrawerOpen && (
          <div className="border-t border-stone-100 px-4 pt-3 pb-4">
            <form
              onSubmit={handleRequestJoinByCode}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="text"
                dir="ltr"
                aria-label="كود الدعوة للمجموعة المقفولة"
                value={inviteCode}
                onChange={(e) => {
                  setInviteCode(e.target.value.toUpperCase());
                  setCodeError(null);
                }}
                placeholder="أدخل كود الدعوة (مثال: ALEX26)"
                maxLength={10}
                className="min-h-[46px] flex-1 rounded-xl border border-stone-300 bg-stone-50/50 px-4 py-2 text-center font-mono text-sm font-bold tracking-widest text-stone-900 uppercase outline-none focus:border-emerald-700 focus:bg-white focus:ring-2 focus:ring-emerald-700/15"
              />
              <button
                type="submit"
                disabled={joiningCode || !inviteCode.trim()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-amber-800 disabled:opacity-50"
              >
                {joiningCode && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>انضم بالكود</span>
              </button>
            </form>
            {codeError && (
              <p role="alert" className="mt-2 text-xs font-medium text-red-600">
                {codeError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Search & Rich Filters Panel */}
      <div className="space-y-3 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-xs sm:p-4">
        {/* Search bar + Filter toggle */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              aria-label="البحث باسم المسجد أو المنطقة أو وصف الرباعية"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ابحث باسم المسجد، المنطقة، أو وصف الرباعية..."
              className="min-h-[44px] w-full rounded-xl border border-stone-200 bg-stone-50/60 py-2 pr-10 pl-10 text-sm text-stone-900 outline-none transition focus:border-emerald-700 focus:bg-white focus:ring-2 focus:ring-emerald-700/15"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText("")}
                aria-label="مسح البحث"
                className="absolute top-1/2 left-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-stone-500 hover:bg-stone-200/70 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            aria-label="فلاتر وترتيب المجموعات"
            aria-expanded={filtersExpanded}
            onClick={() => setFiltersExpanded((v) => !v)}
            className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              filtersExpanded || activeFilterCount > 0
                ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">فلاتر</span>
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-emerald-800 px-1 text-[10px] font-extrabold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Always-visible quick prayer & day chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "all", label: "كل الصلوات" },
              { value: "dhuhr", label: "☀️ الظهر" },
              { value: "asr", label: "🌇 العصر" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPrayerFilter(opt.value)}
              aria-pressed={prayerFilter === opt.value}
              className={`min-h-[44px] rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                prayerFilter === opt.value
                  ? "bg-amber-700 text-white shadow-2xs"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200/70"
              }`}
            >
              {opt.label}
            </button>
          ))}

          <span className="mx-0.5 h-4 w-px bg-stone-200" />

          {(
            [
              { value: "all", label: "كل الأيام" },
              { value: "today", label: "اليوم" },
              { value: "tomorrow", label: "غداً" },
              { value: "custom", label: "تاريخ محدد" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={dateFilter === opt.value}
              onClick={() => {
                setDateFilter(opt.value);
                if (opt.value === "custom" && !customDate) {
                  setCustomDate(todayISO);
                }
              }}
              className={`min-h-[44px] rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                dateFilter === opt.value
                  ? "bg-emerald-800 text-white shadow-2xs"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200/70"
              }`}
            >
              {opt.label}
            </button>
          ))}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mr-auto inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-bold text-red-600 hover:bg-red-50"
            >
              <X className="h-3.5 w-3.5" />
              <span>مسح</span>
            </button>
          )}
        </div>

        {/* Custom date input when "تاريخ محدد" is selected */}
        {dateFilter === "custom" && (
          <div className="flex items-center gap-2 pt-0.5">
            <Calendar className="h-4 w-4 text-emerald-700" />
            <input
              type="date"
              aria-label="اختر تاريخاً محدداً للتصفية"
              min={todayISO}
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-800 outline-none focus:border-emerald-700"
            />
          </div>
        )}

        {/* Expanded panel: Sort + Location + Radius */}
        {filtersExpanded && (
          <div className="space-y-3 border-t border-stone-100 pt-3">
            {/* Sort options */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-stone-500">
                <ArrowUpDown className="h-3.5 w-3.5" />
                <span>الترتيب:</span>
              </span>
              {(
                [
                  { value: "distance", label: "الأقرب مسافة" },
                  { value: "date", label: "الأقرب موعداً" },
                  { value: "seats", label: "الأكثر مقاعد متاحة" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={sortBy === opt.value}
                  onClick={() => setSortBy(opt.value)}
                  className={`min-h-[44px] rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    sortBy === opt.value
                      ? "bg-emerald-800 text-white"
                      : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Location & Radius Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-stone-600">
          <button
            type="button"
            onClick={requestLocation}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-emerald-900 shadow-xs transition hover:bg-emerald-50"
          >
            <Crosshair className="h-3.5 w-3.5 text-emerald-700" />
            <span>تحديث موقعي</span>
          </button>
          <span>{locationLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-1.5 shadow-xs">
            <span className="shrink-0 text-xs font-bold text-stone-600">
              النطاق: <span className="text-emerald-800">{draftRadiusKm} كم</span>
            </span>
            <input
              type="range"
              min={5}
              max={300}
              step={5}
              value={draftRadiusKm}
              onChange={(e) => setDraftRadiusKm(Number(e.target.value))}
              onPointerUp={() => {
                if (draftRadiusKm !== radiusKm) {
                  setLoading(true);
                  setRadiusKm(draftRadiusKm);
                }
              }}
              onKeyUp={() => {
                if (draftRadiusKm !== radiusKm) {
                  setLoading(true);
                  setRadiusKm(draftRadiusKm);
                }
              }}
              aria-label="نطاق البحث بالكيلومتر"
              className="h-1.5 w-24 cursor-pointer accent-emerald-800 sm:w-28"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {RADIUS_PRESETS.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={radiusKm === r}
                onClick={() => {
                  setDraftRadiusKm(r);
                  if (r !== radiusKm) {
                    setLoading(true);
                    setRadiusKm(r);
                  }
                }}
                className={`min-h-[44px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  radiusKm === r
                    ? "bg-emerald-800 text-white"
                    : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                }`}
              >
                {r} كم
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="animate-pulse space-y-3 rounded-2xl border border-stone-200/80 bg-white p-5"
            >
              <div className="flex justify-between">
                <div className="h-6 w-20 rounded-full bg-stone-200/80" />
                <div className="h-6 w-24 rounded-full bg-amber-100/80" />
              </div>
              <div className="h-5 w-3/4 rounded-lg bg-stone-200/90" />
              <div className="h-3.5 w-1/2 rounded-lg bg-stone-100" />
              <div className="h-12 w-full rounded-xl bg-stone-100" />
              <div className="flex justify-between border-t border-stone-100 pt-3">
                <div className="h-4 w-20 rounded bg-stone-200/70" />
                <div className="h-4 w-24 rounded bg-emerald-100" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-3xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700"
        >
          {error}
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <MapPin className="h-10 w-10 text-emerald-700/50" />
          <h2 className="mt-3 text-base font-extrabold text-stone-800">
            {groups.length > 0
              ? "لا توجد مجموعات تطابق الفلاتر المختارة"
              : `لا توجد مجموعات مفتوحة في نطاق ${radiusKm} كم حالياً`}
          </h2>
          <p className="mt-1 max-w-sm text-xs leading-6 text-stone-500">
            {groups.length > 0
              ? "جرّب تغيير وقت الصلاة أو اليوم أو مسح الفلاتر لعرض كل المجموعات القريبة."
              : "جرّب توسيع نطاق البحث أو كن أول من يبادر بإنشاء مجموعة رباعية في مسجد قريب منك."}
          </p>
          {groups.length > 0 ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900"
            >
              <X className="h-4 w-4" />
              <span>مسح جميع الفلاتر</span>
            </button>
          ) : (
            <Link
              href="/groups/new"
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900"
            >
              <PlusCircle className="h-4 w-4" />
              <span>إنشاء مجموعة الآن</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {activeFilterCount > 0 && (
            <p className="text-xs font-semibold text-stone-500">
              عرض {filteredGroups.length} من أصل {groups.length} مجموعة متاحة
            </p>
          )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredGroups.map((group) => {
            const seatsLeft = group.max_members - Number(group.member_count);
            return (
              <Link
                key={group.id}
                href={`/groups/${group.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
              >
                <div className="space-y-3">
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                        <MapPin className="h-3 w-3" />
                        <span>{formatDistanceKm(group.distance_km)}</span>
                      </span>
                      {group.join_mode === "approval" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200/70">
                          <UserCheck className="h-3 w-3 text-amber-600" />
                          <span>بموافقة المنشئ</span>
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                      <Clock className="h-3 w-3" />
                      <span>{formatPrayerTime(group.prayer_time)}</span>
                    </span>
                  </div>

                  {/* Mosque Name */}
                  <div>
                    <h2 className="line-clamp-1 text-base font-extrabold text-emerald-950 group-hover:text-emerald-800">
                      {group.mosque_name}
                    </h2>
                    {group.mosque_address && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-stone-500">
                        {group.mosque_address}
                      </p>
                    )}
                  </div>

                  {/* Date & Creator Trust Score + Aggregate Rating */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-stone-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-emerald-700" />
                      <span>{formatArabicShortDate(group.event_date)}</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(group.creator_completed_count ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200/70">
                          <Award className="h-3 w-3 text-amber-600" />
                          <span>
                            المنشئ {formatCompletedScore(group.creator_completed_count ?? 0)}
                          </span>
                        </span>
                      )}
                      {(group.creator_rating_count ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200/70">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          <span dir="ltr">
                            {Number(group.creator_rating_avg ?? 0).toFixed(1)}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Description preview */}
                  {group.description && (
                    <div className="rounded-xl bg-stone-50 px-3 py-2.5">
                      <p className="line-clamp-2 text-xs leading-6 text-stone-600">
                        {group.description}
                      </p>
                    </div>
                  )}
                </div>

                {/* Footer with visual seat progress */}
                <div className="mt-4 space-y-2 border-t border-stone-100 pt-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700">
                      <Users className="h-4 w-4 text-emerald-700" />
                      <span>
                        {group.member_count} / {group.max_members} أفراد
                      </span>
                    </div>
                    <span className="text-xs font-bold text-emerald-800">
                      {seatsLeft === 1
                        ? "متبقي مقعد واحد"
                        : seatsLeft === 2
                          ? "متبقي مقعدان"
                          : `متبقي ${seatsLeft} مقاعد`}{" "}
                      ←
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {Array.from({ length: group.max_members }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 flex-1 rounded-full ${
                          idx < Number(group.member_count)
                            ? "bg-emerald-700"
                            : "bg-stone-200"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        </div>
      )}
      {/* Confirm Join Private Group by Code Modal */}
      <ConfirmModal
        open={confirmCodeOpen}
        title="تأكيد الانضمام بكود الدعوة"
        description={
          <p>
            هل تريد الانضمام إلى المجموعة المقفولة بالكود{" "}
            <span
              dir="ltr"
              className="rounded-md bg-amber-50 px-2 py-0.5 font-mono font-extrabold text-amber-900"
            >
              {inviteCode.trim().toUpperCase()}
            </span>
            ؟ (مجموعة واحدة في كل يوم، وبحد أقصى ٣ مجموعات نشطة في أيام مختلفة).
          </p>
        }
        confirmLabel="نعم، تأكيد الانضمام"
        variant="amber"
        loading={joiningCode}
        onConfirm={handleConfirmJoinByCode}
        onCancel={() => setConfirmCodeOpen(false)}
      />
    </div>
  );
}
