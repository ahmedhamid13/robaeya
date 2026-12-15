import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, Lock } from "lucide-react";
import { RobaeyaLogo } from "@/components/brand/RobaeyaLogo";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  robots: { index: false, follow: false },
};

const NEXT_ROUTE_LABELS: Record<string, string> = {
  "/my-group": "مجموعاتي النشطة",
  "/profile": "حسابي",
  "/groups/new": "إنشاء مجموعة جديدة",
  "/notifications": "الإشعارات",
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath =
    params.next &&
    params.next.startsWith("/") &&
    !params.next.startsWith("//") &&
    !params.next.startsWith("/\\")
      ? params.next
      : "/groups";
  const targetLabel = NEXT_ROUTE_LABELS[nextPath];

  return (
    <div className="bg-islamic-pattern flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-stone-600 transition hover:text-emerald-800"
          >
            <ArrowRight className="h-4 w-4" />
            <span>الرئيسية</span>
          </Link>
          <Link
            href="/groups"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-emerald-800 transition hover:underline"
          >
            <Compass className="h-4 w-4" />
            <span>المجموعات القريبة</span>
          </Link>
        </div>

        <div className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <RobaeyaLogo size="lg" showText={false} />
            <h1 className="mt-4 text-2xl font-extrabold text-emerald-950">
              أهلاً بك في <span className="font-serif text-emerald-900">رُبَاعِيَّة</span>
            </h1>
            <p className="mt-1.5 text-sm text-stone-500">
              سجّل دخولك لتكوين مجموعة أو الانضمام لأقرب مجموعة حولك
            </p>
            {targetLabel && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200/70">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>سجّل الدخول أولاً لفتح «{targetLabel}»</span>
              </div>
            )}
          </div>

          <LoginForm nextPath={nextPath} initialError={params.error} />
        </div>
      </div>
    </div>
  );
}
