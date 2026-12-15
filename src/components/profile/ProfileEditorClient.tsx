"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { COUNTRIES, DEFAULT_COUNTRY_CODE } from "@/lib/countries";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { translateError } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

export function ProfileEditorClient({
  userId,
  initialName,
  initialCountryCode,
}: {
  userId: string;
  initialName: string;
  initialCountryCode: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [countryCode, setCountryCode] = useState(
    initialCountryCode || DEFAULT_COUNTRY_CODE
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("الاسم يجب أن يكون حرفين على الأقل.");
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
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? "تعذر حفظ البيانات.");
        } else {
          setSaved(true);
          router.refresh();
        }
        return;
      }

      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ full_name: trimmed, country_code: countryCode })
        .eq("id", userId);

      if (updateError) {
        setError(translateError(updateError.message));
      } else {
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
          البلد (تظهر مساجد هذا البلد فقط عند إنشاء مجموعة)
        </label>
        <select
          id="profileCountry"
          value={countryCode}
          onChange={(e) => {
            setCountryCode(e.target.value);
            setSaved(false);
          }}
          className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.nameAr}
            </option>
          ))}
        </select>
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

      {error && <p className="text-xs text-red-600">{error}</p>}
    </form>
  );
}
