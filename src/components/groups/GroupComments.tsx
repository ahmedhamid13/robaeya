"use client";

import { useState } from "react";
import { Loader2, MessageSquare, RefreshCw, Send, Trash2 } from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { createClient } from "@/lib/supabase/client";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import type { GroupCommentWithProfile } from "@/types/database";
import { formatRelativeTime, translateError } from "@/lib/format";

interface GroupCommentsProps {
  groupId: string;
  currentUserId: string;
  currentUserName: string;
  isCreator: boolean;
  isActive: boolean;
  initialComments: GroupCommentWithProfile[];
}

export function GroupComments({
  groupId,
  currentUserId,
  currentUserName,
  isCreator,
  isActive,
  initialComments,
}: GroupCommentsProps) {
  const [comments, setComments] =
    useState<GroupCommentWithProfile[]>(initialComments);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch(
          `/api/local/groups/action?groupId=${encodeURIComponent(groupId)}`
        );
        const data = (await res.json()) as {
          comments?: GroupCommentWithProfile[];
        };
        if (!res.ok) {
          setError("تعذر تحديث التعليقات.");
          return;
        }
        setComments(data.comments ?? []);
        return;
      }

      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from("group_comments")
        .select(
          "id, group_id, user_id, body, created_at, profile:profiles(id, full_name, avatar_url)"
        )
        .eq("group_id", groupId)
        .order("created_at", { ascending: true })
        .limit(100);

      if (fetchError) {
        setError("تعذر تحديث التعليقات.");
        return;
      }

      const normalized = (data ?? []).map((row) => ({
        id: row.id as string,
        group_id: row.group_id as string,
        user_id: row.user_id as string,
        body: row.body as string,
        created_at: row.created_at as string,
        profile: Array.isArray(row.profile)
          ? (row.profile[0] ?? null)
          : (row.profile ?? null),
      })) as GroupCommentWithProfile[];

      setComments(normalized);
    } catch {
      setError("تعذر الاتصال بالخادم أثناء تحديث التعليقات.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || !isActive) return;

    setSending(true);
    setError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "addComment",
            groupId,
            commentBody: trimmed,
          }),
        });
        const data = (await res.json()) as {
          comment?: {
            id: string;
            group_id: string;
            user_id: string;
            body: string;
            created_at: string;
          };
          error?: string;
        };
        if (!res.ok || !data.comment) {
          setError(data.error ?? "تعذر إضافة التعليق.");
          return;
        }
        setComments((prev) => [
          ...prev,
          {
            ...data.comment!,
            profile: {
              id: currentUserId,
              full_name: currentUserName,
              avatar_url: null,
            },
          },
        ]);
        setBody("");
        return;
      }

      const supabase = createClient();
      const { data, error: insertError } = await supabase
        .from("group_comments")
        .insert({
          group_id: groupId,
          user_id: currentUserId,
          body: trimmed,
        })
        .select("id, group_id, user_id, body, created_at")
        .single();

      if (insertError || !data) {
        setError(translateError(insertError?.message));
        return;
      }

      setComments((prev) => [
        ...prev,
        {
          id: data.id as string,
          group_id: data.group_id as string,
          user_id: data.user_id as string,
          body: data.body as string,
          created_at: data.created_at as string,
          profile: {
            id: currentUserId,
            full_name: currentUserName,
            avatar_url: null,
          },
        },
      ]);
      setBody("");
    } catch {
      setError("تعذر إرسال التعليق. تحقق من اتصالك بالإنترنت.");
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteId) return;
    setDeleting(true);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "deleteComment",
            commentId: pendingDeleteId,
          }),
        });
        if (res.ok) {
          setComments((prev) => prev.filter((c) => c.id !== pendingDeleteId));
        }
        setPendingDeleteId(null);
        return;
      }

      const supabase = createClient();
      const { error: delError } = await supabase
        .from("group_comments")
        .delete()
        .eq("id", pendingDeleteId);
      if (delError) {
        setError(translateError(delError.message));
      } else {
        setComments((prev) => prev.filter((c) => c.id !== pendingDeleteId));
      }
      setPendingDeleteId(null);
    } catch {
      setError("تعذر حذف التعليق. تحقق من اتصالك بالإنترنت.");
      setPendingDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-emerald-700" />
          <h2 className="text-base font-extrabold text-emerald-950">
            تعليقات التنسيق ({comments.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-bold text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
          />
          <span>تحديث</span>
        </button>
      </div>

      {/* Comments list */}
      <div className="max-h-[380px] space-y-3 overflow-y-auto pl-1">
        {comments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50/70 px-4 py-8 text-center text-xs text-stone-500">
            لا توجد تعليقات بعد. ابدأ بالتنسيق مع أعضاء المجموعة حول مكان التجمع وبقية أعمال الرباعية.
          </div>
        ) : (
          comments.map((comment) => {
            const isOwn = comment.user_id === currentUserId;
            const canDelete = isOwn || isCreator;
            const authorName = comment.profile?.full_name ?? "عضو رباعية";

            return (
              <div
                key={comment.id}
                className={`rounded-2xl p-3.5 ${
                  isOwn
                    ? "bg-emerald-50/90 ring-1 ring-emerald-200/70"
                    : "bg-stone-50 ring-1 ring-stone-200/70"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-950">
                    {authorName} {isOwn && "(أنت)"}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      suppressHydrationWarning
                      className="text-[11px] text-stone-600"
                    >
                      {formatRelativeTime(comment.created_at)}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(comment.id)}
                        title="حذف التعليق"
                        aria-label="حذف التعليق"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 transition hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-6 text-stone-800">
                  {comment.body}
                </p>
              </div>
            );
          })
        )}
      </div>

      {error && (
        <p className="mt-2 text-xs font-medium text-red-600">{error}</p>
      )}

      {/* New comment form */}
      {isActive ? (
        <form onSubmit={handleSend} className="mt-4 flex gap-2">
          <input
            type="text"
            aria-label="كتابة تعليق للتنسيق مع المجموعة"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={500}
            placeholder="اكتب تعليقاً للتنسيق مع المجموعة..."
            className="min-h-[46px] flex-1 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
          <button
            type="submit"
            disabled={sending || !body.trim()}
            aria-label="إرسال التعليق"
            className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center rounded-xl bg-emerald-800 px-4 text-white transition hover:bg-emerald-900 disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      ) : (
        <p className="mt-4 rounded-xl bg-stone-100 px-3 py-2 text-center text-xs text-stone-600">
          التعليقات مغلقة لأن المجموعة منتهية أو ملغاة.
        </p>
      )}
      {/* Confirm Delete Comment Modal */}
      <ConfirmModal
        open={Boolean(pendingDeleteId)}
        title="تأكيد حذف التعليق"
        description="هل أنت متأكد من حذف هذا التعليق؟ لا يمكن التراجع بعد الحذف."
        confirmLabel="نعم، حذف التعليق"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
