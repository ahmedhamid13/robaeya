"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, Star } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/client";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { translateError } from "@/lib/format";
import type {
  GroupMemberWithProfile,
  GroupMySubmittedRating,
  GroupReceivedRating,
} from "@/types/database";

interface MemberRatingsCardProps {
  groupId: string;
  currentUserId: string;
  members: GroupMemberWithProfile[];
  mySubmittedRatings: GroupMySubmittedRating[];
  receivedRatings: GroupReceivedRating[];
}

export function MemberRatingsCard({
  groupId,
  currentUserId,
  members,
  mySubmittedRatings,
  receivedRatings,
}: MemberRatingsCardProps) {
  const router = useRouter();
  const otherMembers = members.filter((m) => m.user_id !== currentUserId);
  const submittedByRatee = new Map(
    mySubmittedRatings.map((r) => [r.ratee_id, r])
  );

  const [draftStars, setDraftStars] = useState<Record<string, number>>({});
  const [draftAnon, setDraftAnon] = useState<Record<string, boolean>>({});
  const [pendingSubmit, setPendingSubmit] = useState<{
    rateeId: string;
    rateeName: string;
    stars: number;
    isAnonymous: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (otherMembers.length === 0 && receivedRatings.length === 0) {
    return null;
  }

  const handleConfirmRating = async () => {
    if (!pendingSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "rateMember",
            groupId,
            rateeId: pendingSubmit.rateeId,
            rating: pendingSubmit.stars,
            isAnonymous: pendingSubmit.isAnonymous,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? "تعذر إرسال التقييم.");
          setPendingSubmit(null);
          return;
        }
        setPendingSubmit(null);
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("submit_member_rating", {
        p_group_id: groupId,
        p_ratee_id: pendingSubmit.rateeId,
        p_rating: pendingSubmit.stars,
        p_is_anonymous: pendingSubmit.isAnonymous,
      });
      if (rpcError) {
        setError(translateError(rpcError.message));
        setPendingSubmit(null);
        return;
      }
      setPendingSubmit(null);
      router.refresh();
    } catch {
      setError("تعذر إرسال التقييم. تحقق من اتصالك بالإنترنت.");
      setPendingSubmit(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 rounded-3xl border border-amber-200/80 bg-white p-4 shadow-xs sm:p-6">
      <div>
        <div className="flex items-center gap-2">
          <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
          <h2 className="text-base font-extrabold text-emerald-950">
            تقييم أعضاء المجموعة
          </h2>
        </div>
        <p className="mt-1 text-xs text-stone-500">
          قيّم زملاءك في هذه الرباعية من ٥ نجوم — يمكنك اختيار إظهار اسمك أو إخفاء هويتك لكل تقييم.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
        >
          {error}
        </div>
      )}

      {otherMembers.length > 0 && (
        <div className="space-y-3">
          {otherMembers.map((member) => {
            const name = member.profile?.full_name ?? "عضو رباعية";
            const already = submittedByRatee.get(member.user_id);
            const selectedStars = draftStars[member.user_id] ?? 0;
            const isAnon = Boolean(draftAnon[member.user_id]);

            return (
              <div
                key={member.user_id}
                className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-sm font-extrabold text-emerald-900">
                      {name.slice(0, 1)}
                    </div>
                    <span className="text-sm font-extrabold text-stone-800">
                      {name}
                    </span>
                  </div>

                  {already ? (
                    <div className="flex items-center gap-2">
                      <div
                        role="img"
                        aria-label={`${already.rating} من 5 نجوم`}
                        className="flex items-center gap-0.5"
                        dir="ltr"
                      >
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            aria-hidden="true"
                            className={`h-4 w-4 ${
                              s <= already.rating
                                ? "fill-amber-400 text-amber-500"
                                : "text-stone-300"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                        <Check className="h-3 w-3" />
                        <span>
                          {already.is_anonymous ? "تم التقييم (مجهول)" : "تم التقييم"}
                        </span>
                      </span>
                    </div>
                  ) : (
                    <div
                      role="radiogroup"
                      aria-label={`تقييم ${name} من ٥ نجوم`}
                      className="flex items-center gap-0.5"
                      dir="ltr"
                    >
                      {[1, 2, 3, 4, 5].map((starVal) => (
                        <button
                          key={starVal}
                          type="button"
                          role="radio"
                          aria-checked={starVal === selectedStars}
                          onClick={() =>
                            setDraftStars((prev) => ({
                              ...prev,
                              [member.user_id]: starVal,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                              e.preventDefault();
                              setDraftStars((prev) => ({
                                ...prev,
                                [member.user_id]: Math.min(5, (prev[member.user_id] ?? 0) + 1),
                              }));
                            } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                              e.preventDefault();
                              setDraftStars((prev) => ({
                                ...prev,
                                [member.user_id]: Math.max(1, (prev[member.user_id] ?? 2) - 1),
                              }));
                            }
                          }}
                          aria-label={`${starVal} من 5 نجوم`}
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition hover:scale-110"
                        >
                          <Star
                            aria-hidden="true"
                            className={`h-6 w-6 transition ${
                              starVal <= selectedStars
                                ? "fill-amber-400 text-amber-500"
                                : "text-stone-300 hover:text-amber-400"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {!already && (
                  <div className="mt-3 flex flex-col gap-2.5 border-t border-stone-200/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      aria-pressed={isAnon}
                      onClick={() =>
                        setDraftAnon((prev) => ({
                          ...prev,
                          [member.user_id]: !isAnon,
                        }))
                      }
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        isAnon
                          ? "border-amber-300 bg-amber-50 text-amber-900"
                          : "border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                      }`}
                    >
                      {isAnon ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                          <span>إخفاء هويتي (تقييم مجهول)</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5 text-emerald-700" />
                          <span>إظهار اسمي مع التقييم</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={selectedStars < 1 || submitting}
                      onClick={() => {
                        setError(null);
                        setPendingSubmit({
                          rateeId: member.user_id,
                          rateeName: name,
                          stars: selectedStars,
                          isAnonymous: isAnon,
                        });
                      }}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-1.5 text-xs font-extrabold text-white transition hover:bg-emerald-900 disabled:opacity-45"
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                      <span>إرسال التقييم</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {receivedRatings.length > 0 && (
        <div className="space-y-2 border-t border-stone-100 pt-4">
          <p className="text-xs font-extrabold text-stone-700">
            التقييمات التي وصلتك في هذه المجموعة ({receivedRatings.length})
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {receivedRatings.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-2"
              >
                <span className="truncate text-xs font-bold text-stone-800">
                  {r.is_anonymous ? "عضو مجهول" : (r.rater_name ?? "عضو رباعية")}
                </span>
                <div
                  role="img"
                  aria-label={`${r.rating} من 5 نجوم`}
                  className="flex items-center gap-0.5"
                  dir="ltr"
                >
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 ${
                        s <= r.rating
                          ? "fill-amber-400 text-amber-500"
                          : "text-stone-300"
                      }`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingSubmit)}
        title="تأكيد إرسال التقييم"
        description={
          pendingSubmit ? (
            <p>
              هل تريد إرسال تقييم{" "}
              <strong className="text-emerald-950">
                {pendingSubmit.stars} من ٥ نجوم
              </strong>{" "}
              للعضو{" "}
              <strong className="text-emerald-950">
                {pendingSubmit.rateeName}
              </strong>{" "}
              ({pendingSubmit.isAnonymous ? "بشكل مجهول بدون إظهار اسمك" : "مع إظهار اسمك"})؟
            </p>
          ) : null
        }
        confirmLabel="نعم، إرسال التقييم"
        loading={submitting}
        onConfirm={handleConfirmRating}
        onCancel={() => setPendingSubmit(null)}
      />
    </div>
  );
}
