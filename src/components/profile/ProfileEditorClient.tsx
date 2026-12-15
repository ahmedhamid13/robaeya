"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Phone } from "lucide-react";
import {
  COUNTRIES,
  DEFAULT_COUNTRY_CODE,
  extractLocalPhoneInput,
  getCountryByCode,
  validateAndFormatMobilePhone,
} from "@/lib/countries";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { translateError } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

export function ProfileEditorClient({
  userId,
  initialName,
  initialCountryCode,
  initialPhone = null,
}: {
  userId: string;
  initialName: string;
  initialCountryCode: string;
  initialPhone?: string | null;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [countryCode, setCountryCode] = useState(
    initialCountryCode || DEFAULT_COUNTRY_CODE
  );
  const [phoneInput, setPhoneInput] = useState(() =>
    extractLocalPhoneInput(initialPhone, initialCountryCode || DEFAULT_COUNTRY_CODE)
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCountry = getCountryByCode(countryCode);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("الاسم يجب أن يكون حرفين على الأقل.");
      return;
    }

    const phoneCheck = validateAndFormatMobilePhone(phoneInput, countryCode);
    if (!phoneCheck.ok) {
      setError(phoneCheck.error);
      return;
    }

    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "updateProfile",
            fullName: trimmed,
            countryCode,
            phone: phoneCheck.e164,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? "تعذر حفظ البيانات.");
        } else {
          setPhoneInput(extractLocalPhoneInput(phoneCheck.e164, countryCode));
          setSaved(true);
          router.refresh();
        }
        return;
      }

      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          full_name: trimmed,
          country_code: countryCode,
          phone: phoneCheck.e164,
        })
        .eq("id", userId);

      if (updateError) {
        setError(translateError(updateError.message));
      } else {
        setPhoneInput(extractLocalPhoneInput(phoneCheck.e164, countryCode));
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div>
        <label
          htmlFor="profileName"
          className="mb-1.5 block text-sm font-semibold text-stone-700"
        >
          الاسم الظاهر لأعضاء المجموعة
        </label>
        <input
          id="profileName"
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
          className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
        />
      </div>

      <div>
        <label
          htmlFor="profileCountry"
          className="mb-1.5 block text-sm font-semibold text-stone-700"
        >
          البلد (تظهر مساجد هذا البلد ويُتحقق من رقم المحمول حسبه)
        </label>
        <select
          id="profileCountry"
          value={countryCode}
          onChange={(e) => {
            setCountryCode(e.target.value);
            setSaved(false);
            setError(null);
          }}
          className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.nameAr} (+{c.dialCode})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="profilePhone"
          className="mb-1.5 block text-sm font-semibold text-stone-700"
        >
          رقم المحمول{" "}
          <span className="text-xs font-normal text-stone-500">
            (اختياري — يظهر لأعضاء مجموعتك فقط عند التفعيل)
          </span>
        </label>
        <div className="flex items-stretch gap-2" dir="ltr">
          <span className="inline-flex min-h-[48px] shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-3.5 text-xs font-extrabold text-emerald-900">
            <Phone className="h-3.5 w-3.5 text-emerald-700" />
            <span>+{selectedCountry.dialCode}</span>
          </span>
          <input
            id="profilePhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            value={phoneInput}
            onChange={(e) => {
              setPhoneInput(e.target.value);
              setSaved(false);
              setError(null);
            }}
            placeholder={selectedCountry.mobileExample}
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>
        <p className="mt-1 text-[11px] text-stone-500">
          مثال لـ {selectedCountry.nameAr}:{" "}
          <span dir="ltr" className="font-mono">
            {selectedCountry.mobileExample}
          </span>{" "}
          — اتركه فارغاً لحذف الرقم.
        </p>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60 sm:w-auto"
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : saved ? (
          <Check className="h-4 w-4" />
        ) : null}
        <span>{saved ? "تم الحفظ" : "حفظ التعديلات"}</span>
      </button>

      {error && (
        <p role="alert" className="text-xs font-semibold text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
