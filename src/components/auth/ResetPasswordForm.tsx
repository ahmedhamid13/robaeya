"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Lock } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { translateError } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

interface ResetPasswordFormProps {
  localToken?: string;
}

export function ResetPasswordForm({ localToken }: ResetPasswordFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(!IS_LOCAL_MODE);
  const [sessionValid, setSessionValid] = useState(
    IS_LOCAL_MODE ? Boolean(localToken) : false
  );
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (IS_LOCAL_MODE) return;
    let active = true;
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        setSessionValid(Boolean(data.user));
        setCheckingSession(false);
      })
      .catch(() => {
        if (!active) return;
        setSessionValid(false);
        setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("كلمة المرور يجب أن تكون ٦ أحرف على الأقل.");
      return;
    }
    if (password !== confirmPassword) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }

    setLoading(true);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "resetPassword",
            token: localToken ?? "",
            password,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? "تعذر تحديث كلمة المرور.");
          return;
        }
        setDone(true);
        window.dispatchEvent(new Event("robaeya:auth-changed"));
        redirectTimerRef.current = setTimeout(() => {
          router.push("/groups");
          router.refresh();
        }, 1200);
        return;
      }

      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) {
        setError(translateError(updateError.message));
        return;
      }

      setDone(true);
      window.dispatchEvent(new Event("robaeya:auth-changed"));
      redirectTimerRef.current = setTimeout(() => {
        router.push("/groups");
        router.refresh();
      }, 1200);
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.");
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center py-8 text-center"
      >
        <Loader2
          aria-hidden="true"
          className="h-6 w-6 animate-spin text-emerald-800"
        />
        <p className="mt-3 text-sm text-stone-500">جارٍ التحقق من صلاحية الرابط...</p>
      </div>
    );
  }

  if (done) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <p className="text-base font-extrabold text-emerald-950">
          تم تحديث كلمة المرور بنجاح!
        </p>
        <p className="text-xs text-emerald-800">
          جارٍ تحويلك إلى التطبيق الآن...
        </p>
      </div>
    );
  }

  if (!sessionValid) {
    return (
      <div className="space-y-4 text-center">
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900"
        >
          رابط إعادة تعيين كلمة المرور غير صالح أو انتهت صلاحيته. يمكنك طلب رابط جديد من صفحة تسجيل الدخول.
        </div>
        <Link
          href="/login"
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900"
        >
          العودة لتسجيل الدخول
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="newPassword"
          className="mb-1.5 block text-sm font-semibold text-stone-700"
        >
          كلمة المرور الجديدة
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            id="newPassword"
            type="password"
            dir="ltr"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-10 pl-4 text-left text-sm text-stone-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="confirmNewPassword"
          className="mb-1.5 block text-sm font-semibold text-stone-700"
        >
          تأكيد كلمة المرور الجديدة
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            id="confirmNewPassword"
            type="password"
            dir="ltr"
            required
            minLength={6}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-10 pl-4 text-left text-sm text-stone-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 disabled:opacity-60"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>حفظ كلمة المرور الجديدة</span>
      </button>
    </form>
  );
}
