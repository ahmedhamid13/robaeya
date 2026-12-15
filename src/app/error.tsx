"use client";

import Link from "next/link";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
        <AlertTriangle className="h-8 w-8" />
      </div>
      <h1 className="mt-4 text-xl font-extrabold text-emerald-950">
        حدث خطأ غير متوقع
      </h1>
      <p className="mt-2 text-sm leading-6 text-stone-500">
        تعذر تحميل هذه الصفحة مؤقتاً. جرّب إعادة المحاولة أو العودة للرئيسية.
      </p>
      <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900"
        >
          <RefreshCw className="h-4 w-4" />
          <span>إعادة المحاولة</span>
        </button>
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-5 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50"
        >
          <Home className="h-4 w-4" />
          <span>الرئيسية</span>
        </Link>
      </div>
    </div>
  );
}
