"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { translateError } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

const CONFIRM_WORD = "حذف";

export function DeleteAccountButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, loading]);

  const closeModal = () => {
    if (loading) return;
    setOpen(false);
    triggerRef.current?.focus();
  };

  const clearLocalDeedsStorage = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith("robaeya_deeds_")) {
          keysToRemove.push(key);
        }
      }
      for (const k of keysToRemove) {
        window.localStorage.removeItem(k);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const canConfirm = confirmText.trim() === CONFIRM_WORD && !loading;

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;

    setLoading(true);
    setError(null);

    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "deleteAccount" }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? "تعذر حذف الحساب. حاول مرة أخرى.");
          return;
        }
        clearLocalDeedsStorage();
        setOpen(false);
        window.dispatchEvent(new Event("robaeya:auth-changed"));
        router.push("/");
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("delete_my_account");
      if (rpcError) {
        setError(translateError(rpcError.message));
        return;
      }
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      clearLocalDeedsStorage();
      setOpen(false);
      window.dispatchEvent(new Event("robaeya:auth-changed"));
      router.push("/");
      router.refresh();
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="rounded-2xl border border-red-200/80 bg-red-50/40 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-bold text-red-900">حذف الحساب نهائياً</p>
            <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
              سيتم مسح بياناتك الشخصية، مجموعاتك، تعليقاتك، وإشعاراتك بشكل نهائي لا يمكن التراجع عنه.
            </p>
          </div>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => {
              setConfirmText("");
              setError(null);
              setOpen(true);
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            <span>حذف الحساب</span>
          </button>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-stone-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          aria-describedby="delete-account-desc"
          onClick={closeModal}
        >
          <div
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={closeModal}
                aria-label="إغلاق"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2
              id="delete-account-title"
              className="mt-4 text-lg font-extrabold text-red-900"
            >
              تأكيد حذف الحساب نهائياً
            </h2>
            <p
              id="delete-account-desc"
              className="mt-2 text-sm leading-6 text-stone-600"
            >
              هذا الإجراء نهائي ولا يمكن التراجع عنه. سيتم حذف حسابك وجميع بياناتك، وإلغاء أي مجموعة نشطة أنشأتها مع إشعار أعضائها.
            </p>

            <form onSubmit={handleDeleteAccount} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="deleteConfirmInput"
                  className="mb-1.5 block text-xs font-bold text-stone-700"
                >
                  للتأكيد، اكتب كلمة{" "}
                  <span className="rounded bg-red-100 px-1.5 py-0.5 font-extrabold text-red-800">
                    {CONFIRM_WORD}
                  </span>{" "}
                  في الحقل أدناه:
                </label>
                <input
                  id="deleteConfirmInput"
                  type="text"
                  autoComplete="off"
                  autoFocus
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={CONFIRM_WORD}
                  className="min-h-[46px] w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-bold text-stone-900 outline-none transition focus:border-red-600 focus:ring-2 focus:ring-red-600/15"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={loading}
                  onClick={closeModal}
                  className="min-h-[44px] rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60"
                >
                  تراجع
                </button>
                <button
                  type="submit"
                  disabled={!canConfirm}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>نعم، احذف حسابي نهائياً</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
