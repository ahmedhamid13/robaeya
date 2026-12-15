import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "الانضمام بكود دعوة",
  robots: { index: false, follow: false },
};
import { KeyRound } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { createClient } from "@/lib/supabase/server";
import { JoinByCodeClient } from "@/components/groups/JoinByCodeClient";

interface JoinPageProps {
  searchParams: Promise<{ code?: string }>;
}

export default async function JoinPage({ searchParams }: JoinPageProps) {
  const params = await searchParams;
  const code = params.code ?? "";
  const nextUrl = code ? `/join?code=${encodeURIComponent(code)}` : "/join";

  if (IS_LOCAL_MODE) {
    const localUser = await getLocalSessionUser();
    if (!localUser) redirect(`/login?next=${encodeURIComponent(nextUrl)}`);
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect(`/login?next=${encodeURIComponent(nextUrl)}`);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <KeyRound className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-emerald-950">
            الانضمام لمجموعة مقفولة
          </h1>
          <p className="mt-1 text-xs leading-5 text-stone-500">
            أدخل كود الدعوة المرسل إليك للانضمام المباشر لمجموعة الرباعية
          </p>
        </div>

        <JoinByCodeClient initialCode={code} />
      </div>
    </div>
  );
}
