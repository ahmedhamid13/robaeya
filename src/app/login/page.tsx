import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  robots: { index: false, follow: false },
};
import { RobaeyaLogo } from "@/components/brand/RobaeyaLogo";
import { LoginForm } from "@/components/auth/LoginForm";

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

  return (
    <div className="bg-islamic-pattern flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 transition hover:text-emerald-800"
          >
            <ArrowRight className="h-4 w-4" />
            <span>الرئيسية</span>
          </Link>
        </div>

        <div className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <RobaeyaLogo size="lg" showText={false} />
            <h1 className="mt-4 text-2xl font-extrabold text-emerald-950">
              أهلاً بك في رباعية
            </h1>
            <p className="mt-1.5 text-sm text-stone-500">
              سجّل دخولك لتكوين مجموعة أو الانضمام لأقرب مجموعة حولك
            </p>
          </div>

          <LoginForm nextPath={nextPath} initialError={params.error} />
        </div>
      </div>
    </div>
  );
}
