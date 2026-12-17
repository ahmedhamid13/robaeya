"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe, Loader2, Lock, Mail, Phone, User } from "lucide-react";
import {
  COUNTRIES,
  DEFAULT_COUNTRY_CODE,
  getCountryByCode,
  validateAndFormatMobilePhone,
} from "@/lib/countries";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { trackEvent } from "@/lib/analytics";
import { translateError } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

interface LoginFormProps {
  nextPath: string;
  initialError?: string;
}

export function LoginForm({ nextPath, initialError }: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [phoneInput, setPhoneInput] = useState("");
  const selectedCountry = getCountryByCode(countryCode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const policyCheckboxRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    initialError === "auth_failed"
      ? "تعذر إتمام تسجيل الدخول. حاول مرة أخرى."
      : null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [localResetPath, setLocalResetPath] = useState<string | null>(null);

  const ensurePoliciesAccepted = (): boolean => {
    if (acceptedPolicies) return true;
    setError("يرجى الموافقة على سياسة الخصوصية وإخلاء المسؤولية أولاً للمتابعة.");
    policyCheckboxRef.current?.focus();
    return false;
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    if (!ensurePoliciesAccepted()) return;
    setGoogleLoading(true);
    try {
      if (IS_LOCAL_MODE) {
        window.location.assign(
          `${window.location.origin}/api/local/auth/google?next=${encodeURIComponent(
            nextPath
          )}`
        );
        return;
      }

      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        nextPath
      )}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (oauthError) {
        setError(translateError(oauthError.message));
        setGoogleLoading(false);
      }
    } catch {
      setError("حدث خطأ غير متوقع أثناء الاتصال بجوجل.");
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!ensurePoliciesAccepted()) return;

    if (!email.trim() || !password) {
      setError("يرجى إدخال البريد الإلكتروني وكلمة المرور.");
      return;
    }

    if (mode === "signup" && fullName.trim().length < 2) {
      setError("يرجى إدخال الاسم (حرفان على الأقل).");
      return;
    }

    if (password.length < 6) {
      setError("كلمة المرور يجب أن تكون ٦ أحرف على الأقل.");
      return;
    }

    let formattedPhone: string | null = null;
    if (mode === "signup" && phoneInput.trim()) {
      const check = validateAndFormatMobilePhone(phoneInput, countryCode);
      if (!check.ok) {
        setError(check.error);
        return;
      }
      formattedPhone = check.e164;
    }

    setLoading(true);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: mode,
            email: email.trim(),
            password,
            fullName: fullName.trim(),
            countryCode,
            phone: formattedPhone,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? "تعذر إتمام العملية.");
          return;
        }
        trackEvent(mode === "signup" ? "auth_signup" : "auth_login", {
          provider: "email",
        });
        window.dispatchEvent(new Event("robaeya:auth-changed"));
        router.push(nextPath);
        router.refresh();
        return;
      }

      const supabase = createClient();

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
          return;
        }
        trackEvent("auth_login", { provider: "email" });
        window.dispatchEvent(new Event("robaeya:auth-changed"));
        router.push(nextPath);
        router.refresh();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              country_code: countryCode,
              phone: formattedPhone,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
              nextPath
            )}`,
          },
        });
        if (signUpError) {
          setError(translateError(signUpError.message));
          return;
        }
        trackEvent("auth_signup", { provider: "email" });
        if (data.session) {
          window.dispatchEvent(new Event("robaeya:auth-changed"));
          router.push(nextPath);
          router.refresh();
        } else {
          setNotice(
            "تم إنشاء حسابك بنجاح! يرجى تأكيد بريدك الإلكتروني من الرسالة المرسلة إليك ثم تسجيل الدخول."
          );
          setMode("signin");
        }
      }
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLocalResetPath(null);

    if (!email.trim()) {
      setError("يرجى إدخال بريدك الإلكتروني.");
      return;
    }

    setLoading(true);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "requestReset",
            email: email.trim(),
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          localResetPath?: string | null;
        };
        if (!res.ok) {
          setError(data.error ?? "تعذر معالجة الطلب.");
          return;
        }
        setNotice(
          "إذا كان هذا البريد الإلكتروني مسجلاً لدينا، فقد تم تجهيز رابط إعادة تعيين كلمة المرور."
        );
        if (data.localResetPath) {
          setLocalResetPath(data.localResetPath);
        }
        return;
      }

      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        "/reset-password"
      )}`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo }
      );
      if (resetError) {
        setError(translateError(resetError.message));
        return;
      }
      setNotice(
        "إذا كان هذا البريد الإلكتروني مسجلاً لدينا، فقد أرسلنا لك رابطاً لإعادة تعيين كلمة المرور. يرجى فحص البريد الوارد أو الرسائل غير المرغوب فيها."
      );
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.");
    } finally {
      setLoading(false);
    }
  };

  if (mode === "reset") {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-4 text-center">
          <p className="text-sm font-extrabold text-emerald-950">
            استرجاع كلمة المرور
          </p>
          <p className="mt-1 text-xs leading-relaxed text-stone-600">
            أدخل بريدك الإلكتروني وسنرسل لك رابطاً لتعيين كلمة مرور جديدة.
          </p>
        </div>

        <form onSubmit={handlePasswordResetRequest} className="space-y-4">
          <div>
            <label
              htmlFor="resetEmail"
              className="mb-1.5 block text-sm font-semibold text-stone-700"
            >
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="resetEmail"
                type="email"
                dir="ltr"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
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

          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
            >
              <p>{notice}</p>
              {localResetPath && (
                <Link
                  href={localResetPath}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
                >
                  فتح رابط إعادة التعيين (الوضع المحلي)
                </Link>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>إرسال رابط إعادة التعيين</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
              setNotice(null);
              setLocalResetPath(null);
            }}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
          >
            العودة لتسجيل الدخول
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Mode switcher */}
      <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1">
        <button
          type="button"
          aria-pressed={mode === "signin"}
          onClick={() => {
            setMode("signin");
            setError(null);
            setNotice(null);
          }}
          className={`min-h-[44px] rounded-lg py-2.5 text-sm font-bold transition ${
            mode === "signin"
              ? "bg-white text-emerald-900 shadow-sm"
              : "text-stone-500 hover:text-stone-800"
          }`}
        >
          تسجيل الدخول
        </button>
        <button
          type="button"
          aria-pressed={mode === "signup"}
          onClick={() => {
            setMode("signup");
            setError(null);
            setNotice(null);
          }}
          className={`min-h-[44px] rounded-lg py-2.5 text-sm font-bold transition ${
            mode === "signup"
              ? "bg-white text-emerald-900 shadow-sm"
              : "text-stone-500 hover:text-stone-800"
          }`}
        >
          حساب جديد
        </button>
      </div>

      {/* Policy & Disclaimer Agreement */}
      <label
        htmlFor="acceptPolicies"
        className={`flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed transition ${
          acceptedPolicies
            ? "border-emerald-200 bg-emerald-50/60 text-stone-700"
            : "border-stone-200 bg-stone-50/70 text-stone-600 hover:border-stone-300"
        }`}
      >
        <input
          ref={policyCheckboxRef}
          id="acceptPolicies"
          type="checkbox"
          checked={acceptedPolicies}
          aria-invalid={Boolean(error && !acceptedPolicies)}
          onChange={(e) => {
            setAcceptedPolicies(e.target.checked);
            if (e.target.checked) setError(null);
          }}
          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-stone-300 accent-emerald-800"
        />
        <span>
          أوافق على{" "}
          <Link
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="font-bold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
          >
            سياسة الخصوصية وإخلاء المسؤولية
          </Link>{" "}
          الخاصة بالتطبيق.
        </span>
      </label>

      {/* Google OAuth Button */}
      {IS_LOCAL_MODE ? (
        <a
          href={`/api/local/auth/google?next=${encodeURIComponent(nextPath)}`}
          onClick={(e) => {
            if (!ensurePoliciesAccepted()) {
              e.preventDefault();
            }
          }}
          className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-bold text-stone-800 shadow-xs transition hover:bg-stone-50"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          <span>المتابعة بحساب جوجل</span>
        </a>
      ) : (
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || loading}
          className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-bold text-stone-800 shadow-xs transition hover:bg-stone-50 disabled:opacity-60"
        >
          {googleLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
          ) : (
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          )}
          <span>المتابعة بحساب جوجل</span>
        </button>
      )}

      <div className="relative flex items-center justify-center">
        <div className="w-full border-t border-stone-200" />
        <span className="shrink-0 whitespace-nowrap bg-white px-3 text-xs font-medium text-stone-400">
          أو بالبريد الإلكتروني
        </span>
        <div className="w-full border-t border-stone-200" />
      </div>

      {/* Email & Password Form */}
      <form onSubmit={handleEmailSubmit} className="space-y-4">
        {mode === "signup" && (
          <>
            <div>
              <label
                htmlFor="fullName"
                className="mb-1.5 block text-sm font-semibold text-stone-700"
              >
                الاسم
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="fullName"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: أحمد محمد"
                  className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-10 pl-4 text-sm text-stone-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="countryCode"
                className="mb-1.5 block text-sm font-semibold text-stone-700"
              >
                البلد (لتحديد المساجد في بلدك)
              </label>
              <div className="relative">
                <Globe className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <select
                  id="countryCode"
                  value={countryCode}
                  onChange={(e) => {
                    setCountryCode(e.target.value);
                    setError(null);
                  }}
                  className="min-h-[48px] w-full appearance-none rounded-xl border border-stone-300 bg-white py-2.5 pr-10 pl-4 text-sm font-semibold text-stone-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.nameAr} (+{c.dialCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="signupPhone"
                className="mb-1.5 block text-sm font-semibold text-stone-700"
              >
                رقم المحمول{" "}
                <span className="text-xs font-normal text-stone-500">
                  (اختياري — للتواصل مع أعضاء مجموعتك فقط)
                </span>
              </label>
              <div className="flex items-stretch gap-2" dir="ltr">
                <span className="inline-flex min-h-[48px] shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-3 text-xs font-extrabold text-emerald-900">
                  <Phone className="h-3.5 w-3.5 text-emerald-700" />
                  <span>+{selectedCountry.dialCode}</span>
                </span>
                <input
                  id="signupPhone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    setError(null);
                  }}
                  placeholder={selectedCountry.mobileExample}
                  className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-sm font-semibold text-stone-700"
          >
            البريد الإلكتروني
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              id="email"
              type="email"
              dir="ltr"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-10 pl-4 text-left text-sm text-stone-900 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="password"
              className="block text-sm font-semibold text-stone-700"
            >
              كلمة المرور
            </label>
            {mode === "signin" && (
              <button
                type="button"
                onClick={() => {
                  setMode("reset");
                  setError(null);
                  setNotice(null);
                  setLocalResetPath(null);
                }}
                className="inline-flex min-h-[44px] items-center px-1 text-xs font-bold text-emerald-800 transition hover:text-emerald-950 hover:underline"
              >
                نسيت كلمة المرور؟
              </button>
            )}
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              id="password"
              type="password"
              dir="ltr"
              required
              minLength={6}
              autoComplete={
                mode === "signin" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
          >
            {notice}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || googleLoading}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{mode === "signin" ? "دخول" : "إنشاء الحساب"}</span>
        </button>
      </form>
    </div>
  );
}
