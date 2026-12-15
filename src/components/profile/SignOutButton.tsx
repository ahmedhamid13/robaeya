"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/client";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

export function SignOutButton() {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleConfirmSignOut = async () => {
    setLoading(true);
    try {
      if (IS_LOCAL_MODE) {
        await fetch("/api/local/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "signout" }),
        });
        window.dispatchEvent(new Event("robaeya:auth-changed"));
        router.push("/");
        return;
      }

      const supabase = createClient();
      await supabase.auth.signOut();
      window.dispatchEvent(new Event("robaeya:auth-changed"));
      router.push("/");
    } catch {
      setConfirmOpen(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        disabled={loading}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
      >
        <LogOut className="h-4 w-4" />
        <span>تسجيل الخروج</span>
      </button>

      <ConfirmModal
        open={confirmOpen}
        title="تأكيد تسجيل الخروج"
        description="هل أنت متأكد من رغبتك في تسجيل الخروج من حسابك؟"
        confirmLabel="نعم، تسجيل الخروج"
        variant="danger"
        loading={loading}
        onConfirm={handleConfirmSignOut}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
