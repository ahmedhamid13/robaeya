import Link from "next/link";
import { WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-200/80 text-stone-600">
        <WifiOff className="h-8 w-8" />
      </div>
      <h1 className="mt-4 text-xl font-extrabold text-emerald-950">
        لا يوجد اتصال بالإنترنت
      </h1>
      <p className="mt-2 text-sm leading-6 text-stone-500">
        تحقق من اتصالك بالإنترنت ثم أعد فتح الصفحة لمتابعة مجموعات رباعية.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-emerald-800 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900"
      >
        المحاولة مرة أخرى
      </Link>
    </div>
  );
}
