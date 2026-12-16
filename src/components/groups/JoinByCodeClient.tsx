"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/client";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { translateError } from "@/lib/format";

export function JoinByCodeClient({ initialCode }: { initialCode: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setError(null);
    setConfirmOpen(true);
  };

  const handleConfirmJoin = async () => {
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return;

    setLoading(true);
    setError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "join",
            groupId: null,
            inviteCode: cleaned,
          }),
        });
        const data = (await res.json()) as { groupId?: string; error?: string };
        if (!res.ok || !data.groupId) {
          setError(data.error ?? "كود الدعوة غير صحيح.");
          setConfirmOpen(false);
          return;
        }
        setConfirmOpen(false);
        router.push(`/groups/${data.groupId}`);
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { data: groupId, error: joinError } = await supabase.rpc(
        "join_robaeya_group",
        {
          p_group_id: null,
          p_invite_code: cleaned,
        }
      );

      if (joinError) {
        setError(translateError(joinError.message));
        setConfirmOpen(false);
        return;
      }

      setConfirmOpen(false);
      router.push(`/groups/${groupId}`);
      router.refresh();
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.");
      setConfirmOpen(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    <form onSubmit={handleRequestSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="joinCode"
          className="mb-1.5 block text-sm font-bold text-stone-700"
        >
          كود الدعوة
        </label>
        <input
          id="joinCode"
          type="text"
          dir="ltr"
          required
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError(null);
          }}
          placeholder="A7K9P2"
          className="min-h-[52px] w-full rounded-xl border border-stone-300 bg-stone-50 px-4 py-3 text-center font-mono text-xl font-extrabold tracking-widest text-stone-900 uppercase outline-none focus:border-emerald-700 focus:bg-white focus:ring-2 focus:ring-emerald-700/15"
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

      <button
        type="submit"
        disabled={loading || !code.trim()}
        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <KeyRound className="h-4 w-4" />
        )}
        <span>انضم للمجموعة</span>
      </button>
    </form>

    <ConfirmModal
      open={confirmOpen}
      title="تأكيد الانضمام بكود الدعوة"
      description={
        <p>
          هل تريد الانضمام إلى المجموعة بالكود{" "}
          <span
            dir="ltr"
            className="rounded-md bg-amber-50 px-2 py-0.5 font-mono font-extrabold text-amber-900"
          >
            {code.trim().toUpperCase()}
          </span>
          ؟
        </p>
      }
      confirmLabel="نعم، تأكيد الانضمام"
      loading={loading}
      onConfirm={handleConfirmJoin}
      onCancel={() => setConfirmOpen(false)}
    />
    </>
  );
}
