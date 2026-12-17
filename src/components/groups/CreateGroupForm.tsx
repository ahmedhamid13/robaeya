"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  Lock,
  MapPin,
  Sparkles,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { trackEvent } from "@/lib/analytics";
import { getUpcomingFastingDays } from "@/lib/fasting-days";
import { createClient } from "@/lib/supabase/client";
import type {
  GroupVisibility,
  JoinMode,
  MosqueOption,
  PrayerTime,
} from "@/types/database";
import {
  formatArabicDate,
  formatPrayerTime,
  getCairoDateOffsetISO,
  getCairoTodayISO,
  isGroupOpenForJoining,
  translateError,
} from "@/lib/format";

const MosquePickerMap = dynamic(
  () =>
    import("@/components/map/MosquePickerMap").then((m) => m.MosquePickerMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[320px] w-full items-center justify-center rounded-2xl border border-stone-200 bg-stone-100 text-xs font-semibold text-stone-500">
        جاري تحميل خريطة المساجد...
      </div>
    ),
  }
);

export function CreateGroupForm({
  userCountryCode = "EG",
  bookedDates = [],
  initialDate,
}: {
  userCountryCode?: string;
  bookedDates?: string[];
  initialDate?: string;
}) {
  const router = useRouter();
  const todayISO = getCairoTodayISO();
  const bookedSet = new Set(bookedDates);
  const upcomingFastingDays = useMemo(() => getUpcomingFastingDays(5), []);
  const todayHasOpenPrayer = isGroupOpenForJoining(todayISO, "asr", "active");

  // Default to valid initialDate, otherwise today (if Asr hasn't passed) or next available day
  const resolvedInitialDate = (() => {
    if (
      initialDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(initialDate) &&
      initialDate >= todayISO &&
      !(initialDate === todayISO && !todayHasOpenPrayer) &&
      !bookedSet.has(initialDate)
    ) {
      return initialDate;
    }
    const startOffset = todayHasOpenPrayer ? 0 : 1;
    for (let offset = startOffset; offset < 14; offset++) {
      const iso = getCairoDateOffsetISO(offset);
      if (!bookedSet.has(iso)) return iso;
    }
    return todayHasOpenPrayer ? todayISO : getCairoDateOffsetISO(1);
  })();

  const [mode, setMode] = useState<"group" | "solo">("group");
  const [eventDate, setEventDate] = useState(resolvedInitialDate);
  const [prayerTime, setPrayerTime] = useState<PrayerTime>(
    resolvedInitialDate === todayISO &&
      !isGroupOpenForJoining(todayISO, "dhuhr", "active")
      ? "asr"
      : "dhuhr"
  );
  const [selectedMosque, setSelectedMosque] = useState<MosqueOption | null>(
    null
  );
  const [maxMembers, setMaxMembers] = useState<number>(5);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [joinMode, setJoinMode] = useState<JoinMode>("instant");
  const isSolo = mode === "solo";
  const effectiveVisibility: GroupVisibility = isSolo ? "solo" : visibility;
  const effectiveMaxMembers = isSolo ? 1 : maxMembers;
  const effectiveJoinMode: JoinMode =
    !isSolo && visibility === "public" ? joinMode : "instant";
  const [description, setDescription] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!eventDate || eventDate < todayISO) {
      setError("يرجى اختيار تاريخ اليوم أو تاريخ قادم.");
      return;
    }

    if (bookedDates.includes(eventDate)) {
      setError(
        "لديك مجموعة نشطة بالفعل في هذا اليوم. اختر يوماً آخر غير محجوز."
      );
      return;
    }

    if (!isGroupOpenForJoining(eventDate, prayerTime, "active")) {
      setError("فات موعد هذه الصلاة اليوم. اختر صلاة العصر أو يوماً قادماً.");
      return;
    }

    if (!selectedMosque) {
      setError("يرجى اختيار المسجد الذي ستبدأ منه صلاة الجنازة من الخريطة.");
      return;
    }

    setConfirmOpen(true);
  };

  const handleConfirmCreate = async () => {
    if (!selectedMosque) return;
    setError(null);
    setSubmitting(true);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event_date: eventDate,
            prayer_time: prayerTime,
            mosque_name: selectedMosque.name,
            mosque_address: selectedMosque.address,
            mosque_osm_id: selectedMosque.osmId,
            mosque_lat: selectedMosque.lat,
            mosque_lng: selectedMosque.lng,
            max_members: effectiveMaxMembers,
            visibility: effectiveVisibility,
            join_mode: effectiveJoinMode,
            description: description.trim() || null,
          }),
        });
        const data = (await res.json()) as {
          group?: { id: string };
          error?: string;
        };
        if (!res.ok || !data.group) {
          setError(data.error ?? "تعذر إنشاء الرباعية.");
          setConfirmOpen(false);
          return;
        }
        trackEvent("group_create", {
          visibility: effectiveVisibility,
          prayer_time: prayerTime,
          join_mode: effectiveJoinMode,
        });
        router.push(`/groups/${data.group.id}`);
        return;
      }

      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc(
        "create_robaeya_group",
        {
          p_event_date: eventDate,
          p_prayer_time: prayerTime,
          p_mosque_name: selectedMosque.name,
          p_mosque_address: selectedMosque.address,
          p_mosque_osm_id: selectedMosque.osmId,
          p_mosque_lat: selectedMosque.lat,
          p_mosque_lng: selectedMosque.lng,
          p_max_members: effectiveMaxMembers,
          p_visibility: effectiveVisibility,
          p_description: description.trim() || null,
          p_join_mode: effectiveJoinMode,
        }
      );

      if (rpcError) {
        setError(translateError(rpcError.message));
        setConfirmOpen(false);
        return;
      }

      trackEvent("group_create", {
        visibility: effectiveVisibility,
        prayer_time: prayerTime,
        join_mode: effectiveJoinMode,
      });
      const created = data as { id: string } | null;
      if (created?.id) {
        router.push(`/groups/${created.id}`);
      } else {
        router.push("/my-group");
      }
    } catch {
      setError("حدث خطأ أثناء إنشاء المجموعة. حاول مرة أخرى.");
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
    {/* Mode Selector: Group vs Solo */}
    <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <button
        type="button"
        onClick={() => setMode("group")}
        className={`flex items-start gap-3.5 rounded-2xl border p-4 text-right transition ${
          !isSolo
            ? "border-emerald-700 bg-emerald-50/90 ring-2 ring-emerald-700/20"
            : "border-stone-200/90 bg-white hover:bg-stone-50"
        }`}
      >
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            !isSolo
              ? "bg-emerald-800 text-white"
              : "bg-stone-100 text-stone-500"
          }`}
        >
          <Users className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-extrabold text-emerald-950">
            مجموعة رباعية
          </p>
          <p className="mt-0.5 text-xs leading-5 text-stone-500">
            من ٢ إلى ٥ أفراد — مفتوحة للقريبين أو مقفولة بكود دعوة مع رصيد موثوقية
          </p>
        </div>
      </button>

      <button
        type="button"
        onClick={() => setMode("solo")}
        className={`flex items-start gap-3.5 rounded-2xl border p-4 text-right transition ${
          isSolo
            ? "border-amber-600 bg-amber-50/90 ring-2 ring-amber-600/20"
            : "border-stone-200/90 bg-white hover:bg-stone-50"
        }`}
      >
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            isSolo
              ? "bg-amber-600 text-white"
              : "bg-stone-100 text-stone-500"
          }`}
        >
          <User className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-extrabold text-emerald-950">
            رباعية فردية (خاصة بك)
          </p>
          <p className="mt-0.5 text-xs leading-5 text-stone-500">
            لك وحدك — لا تظهر للآخرين وتُحسب ضمن حدك اليومي (١ باليوم / ٣ كحد أقصى)
          </p>
        </div>
      </button>
    </div>

    {!isSolo && (
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/80 px-4 py-3.5 text-amber-950">
        <Sparkles
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
        />
        <p className="text-xs leading-6 font-semibold sm:text-sm">
          استحضر نيّة الدلالة على الخير؛ فلعلّ الله يكتب لك أجر من ينضمّ معك —{" "}
          <span className="font-extrabold text-emerald-950">
            «مَن دَلَّ على خَيرٍ فلَهُ مِثلُ أَجرِ فاعِلِهِ»
          </span>{" "}
          <span className="text-stone-600">(رواه مسلم)</span>.
        </p>
      </div>
    )}

    <form
      onSubmit={handleRequestConfirm}
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      {/* Mosque Picker Column */}
      <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
        <div className="mb-4">
          <h2 className="text-base font-extrabold text-emerald-950">
            ١. اختر المسجد من الخريطة (مساجد فقط)
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            المسجد الذي ستبدأ منه صلاة الجنازة — اضغط على دبوس المسجد أو اختره من القائمة
          </p>
        </div>

        <MosquePickerMap
          countryCode={userCountryCode}
          selectedMosque={selectedMosque}
          onSelectMosque={setSelectedMosque}
        />
      </div>

      {/* Group / Solo Details Column */}
      <div className="space-y-5 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5">
        <h2 className="text-base font-extrabold text-emerald-950">
          {isSolo ? "٢. تفاصيل رباعيتك الفردية" : "٢. تفاصيل المجموعة"}
        </h2>

        {/* Date */}
        <div>
          <label
            htmlFor="eventDate"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-stone-700"
          >
            <Calendar className="h-4 w-4 text-emerald-700" />
            <span>يوم الرباعية</span>
          </label>

          {upcomingFastingDays.length > 0 && (
            <div className="mb-2.5">
              <p
                id="fasting-days-label"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-stone-600"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                <span>أيام الصيام المستحبة القادمة</span>
              </p>
              <div
                role="group"
                aria-labelledby="fasting-days-label"
                className="flex flex-wrap gap-2"
              >
                {upcomingFastingDays.map((day) => {
                  const isSelected = eventDate === day.isoDate;
                  const isBooked = bookedSet.has(day.isoDate);
                  return (
                    <button
                      key={day.isoDate}
                      type="button"
                      disabled={isBooked}
                      aria-pressed={!isBooked && isSelected}
                      onClick={() => {
                        setEventDate(day.isoDate);
                        setError(null);
                      }}
                      className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-right transition ${
                        isBooked
                          ? "cursor-not-allowed border-stone-200 bg-stone-100 text-stone-500"
                          : isSelected
                            ? "border-emerald-700 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-700/20 dark:border-emerald-500"
                            : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <span className="text-xs font-bold leading-4">
                        {day.label}
                      </span>
                      <span className="mt-0.5 text-[11px] font-medium text-stone-500">
                        {isBooked ? "محجوز لديك" : day.sublabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <input
            id="eventDate"
            type="date"
            required
            min={todayISO}
            value={eventDate}
            onChange={(e) => {
              setEventDate(e.target.value);
              setError(null);
            }}
            className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
          {bookedDates.length > 0 && (
            <p className="mt-1.5 text-[11px] font-semibold text-amber-700">
              أيامك المحجوزة حالياً ({bookedDates.length}/3):{" "}
              {bookedDates.map((d) => formatArabicDate(d)).join(" • ")}
            </p>
          )}
        </div>

        {/* Prayer time: Dhuhr or Asr ONLY */}
        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-stone-700">
            <Clock className="h-4 w-4 text-amber-600" />
            <span>ميعاد صلاة الجنازة</span>
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { value: "dhuhr", label: "☀️ صلاة الظهر" },
                { value: "asr", label: "🌇 صلاة العصر" },
              ] as const
            ).map((opt) => {
              const isPastPrayer = !isGroupOpenForJoining(
                eventDate,
                opt.value,
                "active"
              );
              const isSelected = !isPastPrayer && prayerTime === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={isPastPrayer}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setPrayerTime(opt.value);
                    setError(null);
                  }}
                  className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-sm font-bold transition ${
                    isPastPrayer
                      ? "cursor-not-allowed border-stone-200 bg-stone-100 text-stone-500"
                      : isSelected
                        ? "border-emerald-800 bg-emerald-800 text-white shadow-xs"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span>{opt.label}</span>
                  {isPastPrayer && (
                    <span className="text-[10px] font-semibold">
                      فات موعدها اليوم
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Max Members & Visibility (Group mode only) */}
        {!isSolo && (
          <>
            <div>
              <span className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-stone-700">
                <Users className="h-4 w-4 text-emerald-700" />
                <span>الحد الأقصى للأفراد (بحد أقصى ٥)</span>
              </span>
              <div className="grid grid-cols-4 gap-2">
                {[2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setMaxMembers(num)}
                    className={`min-h-[46px] rounded-xl border text-sm font-extrabold transition ${
                      maxMembers === num
                        ? "border-emerald-800 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-700/20"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-bold text-stone-700">
                نوع المجموعة
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setVisibility("public")}
                  className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                    visibility === "public"
                      ? "border-emerald-800 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-700/20"
                      : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                  }`}
                >
                  <Globe className="h-4 w-4 text-emerald-700" />
                  <span>مفتوحة للقريبين</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility("private")}
                  className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                    visibility === "private"
                      ? "border-amber-600 bg-amber-50 text-amber-950 ring-2 ring-amber-600/20"
                      : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                  }`}
                >
                  <Lock className="h-4 w-4 text-amber-600" />
                  <span>مقفولة بكود دعوة</span>
                </button>
              </div>
            </div>

            {visibility === "public" && (
              <div>
                <span className="mb-1.5 block text-sm font-bold text-stone-700">
                  طريقة انضمام الأعضاء
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setJoinMode("instant")}
                    className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center text-xs font-bold transition ${
                      joinMode === "instant"
                        ? "border-emerald-800 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-700/20"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    <Users className="h-4 w-4 text-emerald-700" />
                    <span>انضمام مباشر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setJoinMode("approval")}
                    className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center text-xs font-bold transition ${
                      joinMode === "approval"
                        ? "border-amber-600 bg-amber-50 text-amber-950 ring-2 ring-amber-600/20"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    <UserCheck className="h-4 w-4 text-amber-600" />
                    <span>بموافقة المنشئ</span>
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-stone-500">
                  {joinMode === "approval"
                    ? "يرسل المتقدم طلب انضمام ويصلك إشعار لتقبل أو ترفض دخوله للمجموعة."
                    : "ينضم أي مستخدم مباشرًة ما دامت هناك مقاعد متاحة."}
                </p>
              </div>
            )}
          </>
        )}

        {/* Description for the rest of Roba'eya */}
        <div>
          <label
            htmlFor="description"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-stone-700"
          >
            <Sparkles className="h-4 w-4 text-amber-600" />
            <span>
              {isSolo
                ? "ملاحظاتك وخطتك الشخصية (اختياري)"
                : "خطة باقي الرباعية (اختياري)"}
            </span>
          </label>
          <textarea
            id="description"
            rows={4}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isSolo
                ? "مثال: أبدأ بالصيام ثم صلاة الجنازة في المسجد، بعدها إطعام مسكين في الحي ثم زيارة مريض..."
                : "مثال: نتجمع قبل الصلاة بـ ١٠ دقائق عند الباب الرئيسي، وبعد الجنازة نوزع وجبات إطعام قريبة ثم نزور مريضاً في المستشفى القريب..."
            }
            className="w-full rounded-xl border border-stone-300 bg-white p-3.5 text-sm leading-6 text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-900 disabled:opacity-60"
        >
          <span>
            {isSolo
              ? "مراجعة وتأكيد الرباعية الفردية"
              : "مراجعة وتأكيد إنشاء المجموعة"}
          </span>
        </button>
      </div>
    </form>

    {/* Confirmation Modal */}
    {confirmOpen && selectedMosque && (
      <div
        role="dialog"
        aria-modal="true"
        onClick={() => {
          if (!submitting) setConfirmOpen(false);
        }}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="pb-safe max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl"
        >
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-700" />
              <h3 className="text-base font-extrabold text-emerald-950">
                {isSolo ? "تأكيد إنشاء رباعية فردية" : "تأكيد إنشاء المجموعة"}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              disabled={submitting}
              aria-label="إغلاق"
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-3 rounded-2xl border border-stone-200/80 bg-[#faf8f5] p-4 text-sm">
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="font-extrabold text-emerald-950">
                  {selectedMosque.name}
                </p>
                {selectedMosque.address && (
                  <p className="text-xs text-stone-500">
                    {selectedMosque.address}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-stone-700 ring-1 ring-stone-200">
                <Calendar className="h-3.5 w-3.5 text-emerald-700" />
                <span>{formatArabicDate(eventDate)}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200/70">
                <Clock className="h-3.5 w-3.5" />
                <span>{formatPrayerTime(prayerTime)}</span>
              </span>
              {isSolo ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-amber-900 ring-1 ring-amber-200/70">
                  <User className="h-3.5 w-3.5 text-amber-600" />
                  <span>رباعية فردية خاصة بك</span>
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-stone-700 ring-1 ring-stone-200">
                    <Users className="h-3.5 w-3.5 text-emerald-700" />
                    <span>حتى {maxMembers} أفراد</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-stone-700 ring-1 ring-stone-200">
                    {visibility === "private" ? (
                      <>
                        <Lock className="h-3.5 w-3.5 text-amber-600" />
                        <span>مقفولة بكود</span>
                      </>
                    ) : (
                      <>
                        <Globe className="h-3.5 w-3.5 text-emerald-700" />
                        <span>
                          {joinMode === "approval"
                            ? "مفتوحة (بموافقة المنشئ)"
                            : "مفتوحة (انضمام مباشر)"}
                        </span>
                      </>
                    )}
                  </span>
                </>
              )}
            </div>

            {description.trim() && (
              <p className="line-clamp-3 border-t border-stone-200/70 pt-2.5 text-xs leading-5 text-stone-600">
                {description.trim()}
              </p>
            )}
          </div>

          <p className="mt-3 text-xs leading-5 text-stone-500">
            ملاحظة: يمكنك تسجيل رباعية واحدة فقط في كل يوم — فردية أو ضمن مجموعة (وبحد أقصى ٣ رباعيات نشطة في أيام مختلفة).
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={handleConfirmCreate}
              disabled={submitting}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-emerald-900 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {isSolo ? "تأكيد وإنشاء الرباعية الفردية" : "تأكيد وإنشاء المجموعة"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              disabled={submitting}
              className="flex min-h-[48px] items-center justify-center rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60"
            >
              تعديل البيانات
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
