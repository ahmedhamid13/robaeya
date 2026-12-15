import Link from "next/link";
import { Compass, Home } from "lucide-react";
import { RobaeyaLogo } from "@/components/brand/RobaeyaLogo";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <RobaeyaLogo size="lg" showText={false} />
      <p className="mt-5 text-sm font-extrabold text-amber-700">٤٠٤</p>
      <h1 className="mt-1 text-2xl font-extrabold text-emerald-950">
        الصفحة غير موجودة
      </h1>
      <p className="mt-2 text-sm leading-6 text-stone-500">
        ربما انتهت هذه المجموعة أو تم إلغاؤها، أو أن الرابط غير صحيح.
      </p>
      <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
        <Link
          href="/groups"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900"
        >
          <Compass className="h-4 w-4" />
          <span>المجموعات القريبة</span>
        </Link>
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
