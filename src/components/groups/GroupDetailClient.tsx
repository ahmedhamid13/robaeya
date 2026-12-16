"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Globe,
  Hourglass,
  Loader2,
  Lock,
  LogOut,
  Map,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  Phone,
  Share2,
  Star,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { trackEvent } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";
import { GroupComments } from "@/components/groups/GroupComments";
import { MemberRatingsCard } from "@/components/groups/MemberRatingsCard";
import { StatusCardButton } from "@/components/groups/StatusCardButton";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

const MosqueLocationMap = dynamic(
  () =>
    import("@/components/map/MosqueLocationMap").then(
      (m) => m.MosqueLocationMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="mt-4 h-[200px] w-full animate-pulse rounded-2xl border border-stone-200/90 bg-stone-100 sm:h-[220px]" />
    ),
  }
);
import type {
  GroupCommentWithProfile,
  GroupJoinRequestWithProfile,
  GroupMemberWithProfile,
  GroupMySubmittedRating,
  GroupReceivedRating,
  GroupVisibility,
  JoinMode,
  JoinRequestStatus,
  PrayerTime,
  RobaeyaGroup,
} from "@/types/database";
import {
  formatArabicDate,
  formatCompletedScore,
  formatPrayerTime,
  formatRatingSummary,
  formatRelativeTime,
  getGroupLifecycleInfo,
  translateError,
} from "@/lib/format";
import {
  buildGroupShareMessage,
  buildWhatsAppShareUrl,
  downloadGroupIcs,
} from "@/lib/share-calendar";

interface GroupDetailClientProps {
  group: RobaeyaGroup;
  members: GroupMemberWithProfile[];
  initialComments: GroupCommentWithProfile[];
  pendingRequests?: GroupJoinRequestWithProfile[];
  myJoinRequestStatus?: JoinRequestStatus | null;
  mySubmittedRatings?: GroupMySubmittedRating[];
  receivedRatings?: GroupReceivedRating[];
  currentUserId: string | null;
  currentUserName: string;
  userActiveGroups: { id: string; event_date: string }[];
}

const ROBAYA_CHECKLIST = [
  "الصيام بنية صالحة",
  "اتباع الجنازة في المسجد المحدد",
  "إطعام مسكين في نفس اليوم",
  "عيادة مريض والدعاء له",
];

export function GroupDetailClient({
  group,
  members,
  initialComments,
  pendingRequests = [],
  myJoinRequestStatus = null,
  mySubmittedRatings = [],
  receivedRatings = [],
  currentUserId,
  currentUserName,
  userActiveGroups,
}: GroupDetailClientProps) {
  const router = useRouter();
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmJoinOpen, setConfirmJoinOpen] = useState(false);
  const [confirmCancelRequestOpen, setConfirmCancelRequestOpen] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<{
    request: GroupJoinRequestWithProfile;
    decision: "approve" | "reject";
  } | null>(null);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [confirmSaveEditOpen, setConfirmSaveEditOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editPrayer, setEditPrayer] = useState<PrayerTime>(group.prayer_time);
  const [editMaxMembers, setEditMaxMembers] = useState(group.max_members);
  const [editVisibility, setEditVisibility] = useState<GroupVisibility>(
    group.visibility
  );
  const [editJoinMode, setEditJoinMode] = useState<JoinMode>(
    group.join_mode ?? "instant"
  );
  const [editDescription, setEditDescription] = useState(
    group.description ?? ""
  );
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [calendarSaved, setCalendarSaved] = useState(false);
  const [showInteractiveMap, setShowInteractiveMap] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const calendarTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [checkedDeeds, setCheckedDeeds] = useState<number[]>([]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      if (calendarTimerRef.current) clearTimeout(calendarTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!editOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !editSaving) {
        setEditOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [editOpen, editSaving]);

  useEffect(() => {
    let nextDeeds: number[] = [];
    try {
      const saved = window.localStorage.getItem(`robaeya_deeds_${group.id}`);
      if (saved) {
        const parsed = JSON.parse(saved) as number[];
        if (Array.isArray(parsed)) nextDeeds = parsed;
      }
    } catch {
      // Ignore storage errors
    }
    const timer = setTimeout(() => setCheckedDeeds(nextDeeds), 0);
    return () => clearTimeout(timer);
  }, [group.id]);

  const toggleDeed = (idx: number) => {
    if (!isMember || !currentUserId || !isActive) return;
    setCheckedDeeds((prev) => {
      const next = prev.includes(idx)
        ? prev.filter((i) => i !== idx)
        : [...prev, idx];
      try {
        window.localStorage.setItem(
          `robaeya_deeds_${group.id}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const minEditableMembers = Math.max(2, members.length);

  const handleOpenEdit = () => {
    setEditPrayer(group.prayer_time);
    setEditMaxMembers(Math.max(group.max_members, minEditableMembers));
    setEditVisibility(group.visibility);
    setEditJoinMode(group.join_mode ?? "instant");
    setEditDescription(group.description ?? "");
    setEditError(null);
    setEditOpen(true);
  };

  const handleRequestSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setConfirmSaveEditOpen(true);
  };

  const handleConfirmSaveEdit = async () => {
    setEditError(null);
    setEditSaving(true);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "updateGroup",
            groupId: group.id,
            prayer_time: editPrayer,
            max_members: editMaxMembers,
            visibility: editVisibility,
            join_mode: editVisibility === "public" ? editJoinMode : "instant",
            description: editDescription.trim() || null,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setEditError(data.error ?? "تعذر حفظ التعديلات.");
          setConfirmSaveEditOpen(false);
          return;
        }
        setConfirmSaveEditOpen(false);
        setEditOpen(false);
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.rpc("update_robaeya_group", {
        p_group_id: group.id,
        p_prayer_time: editPrayer,
        p_max_members: editMaxMembers,
        p_visibility: editVisibility,
        p_description: editDescription.trim() || null,
        p_join_mode: editVisibility === "public" ? editJoinMode : "instant",
      });
      if (error) {
        setEditError(translateError(error.message));
        setConfirmSaveEditOpen(false);
        return;
      }
      setConfirmSaveEditOpen(false);
      setEditOpen(false);
      router.refresh();
    } catch {
      setEditError("تعذر حفظ التعديلات. تحقق من اتصالك بالإنترنت.");
      setConfirmSaveEditOpen(false);
    } finally {
      setEditSaving(false);
    }
  };

  const isSolo = group.visibility === "solo";
  const isApprovalMode =
    group.visibility === "public" && group.join_mode === "approval";
  const lifecycle = getGroupLifecycleInfo(
    group.event_date,
    group.prayer_time,
    group.status
  );
  const isUpcoming = lifecycle.phase === "upcoming";
  const isAwaitingClose = lifecycle.phase === "awaiting_close";
  const isActive = isUpcoming || isAwaitingClose;
  const isFinishedForRating = !isSolo && group.status === "completed";
  const isMember = Boolean(
    currentUserId && members.some((m) => m.user_id === currentUserId)
  );
  const isCreator = Boolean(currentUserId && group.creator_id === currentUserId);
  const isFull = members.length >= group.max_members;
  const sameDayOtherGroup = userActiveGroups.find(
    (g) => g.event_date === group.event_date && g.id !== group.id
  );
  const reachedMaxThree = !isMember && userActiveGroups.length >= 3;
  const blockedFromJoining = Boolean(sameDayOtherGroup) || reachedMaxThree;

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${group.mosque_lat},${group.mosque_lng}`;

  const handleJoinClick = () => {
    if (!currentUserId) {
      router.push(`/login?next=${encodeURIComponent(`/groups/${group.id}`)}`);
      return;
    }
    setActionError(null);
    setConfirmJoinOpen(true);
  };

  const handleConfirmJoin = async () => {
    setActionLoading(true);
    setActionError(null);
    try {
      if (isApprovalMode) {
        if (IS_LOCAL_MODE) {
          const res = await fetch("/api/local/groups/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "requestJoin",
              groupId: group.id,
            }),
          });
          const data = (await res.json()) as { error?: string };
          if (!res.ok) {
            setActionError(data.error ?? "تعذر إرسال طلب الانضمام.");
            setConfirmJoinOpen(false);
            return;
          }
          trackEvent("group_join_request", { visibility: group.visibility });
          setConfirmJoinOpen(false);
          router.refresh();
          return;
        }

        const supabase = createClient();
        const { error } = await supabase.rpc("request_join_group", {
          p_group_id: group.id,
        });
        if (error) {
          setActionError(translateError(error.message));
          setConfirmJoinOpen(false);
          return;
        }
        trackEvent("group_join_request", { visibility: group.visibility });
        setConfirmJoinOpen(false);
        router.refresh();
        return;
      }

      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "join",
            groupId: group.id,
            inviteCode: null,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setActionError(data.error ?? "تعذر الانضمام إلى المجموعة.");
          setConfirmJoinOpen(false);
          return;
        }
        trackEvent("group_join", { visibility: group.visibility });
        setConfirmJoinOpen(false);
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.rpc("join_robaeya_group", {
        p_group_id: group.id,
        p_invite_code: null,
      });
      if (error) {
        setActionError(translateError(error.message));
        setConfirmJoinOpen(false);
        return;
      }
      trackEvent("group_join", { visibility: group.visibility });
      setConfirmJoinOpen(false);
      router.refresh();
    } catch {
      setActionError("تعذر تنفيذ الطلب. تحقق من اتصالك بالإنترنت.");
      setConfirmJoinOpen(false);
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmCancelRequest = async () => {
    setActionLoading(true);
    setActionError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "cancelJoinRequest",
            groupId: group.id,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setActionError(data.error ?? "تعذر إلغاء الطلب.");
          setConfirmCancelRequestOpen(false);
          return;
        }
        setConfirmCancelRequestOpen(false);
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.rpc("cancel_join_request", {
        p_group_id: group.id,
      });
      if (error) {
        setActionError(translateError(error.message));
        setConfirmCancelRequestOpen(false);
        return;
      }
      setConfirmCancelRequestOpen(false);
      router.refresh();
    } catch {
      setActionError("تعذر إلغاء الطلب. تحقق من اتصالك بالإنترنت.");
      setConfirmCancelRequestOpen(false);
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmRespondRequest = async () => {
    if (!pendingDecision) return;
    setActionLoading(true);
    setActionError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "respondJoinRequest",
            requestId: pendingDecision.request.id,
            decision: pendingDecision.decision,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setActionError(data.error ?? "تعذر تنفيذ القرار.");
          setPendingDecision(null);
          return;
        }
        setPendingDecision(null);
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.rpc("respond_join_request", {
        p_request_id: pendingDecision.request.id,
        p_decision: pendingDecision.decision,
      });
      if (error) {
        setActionError(translateError(error.message));
        setPendingDecision(null);
        return;
      }
      setPendingDecision(null);
      router.refresh();
    } catch {
      setActionError("تعذر تنفيذ القرار. تحقق من اتصالك بالإنترنت.");
      setPendingDecision(null);
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmComplete = async () => {
    setActionLoading(true);
    setActionError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "completeGroup",
            groupId: group.id,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setActionError(data.error ?? "تعذر إتمام المجموعة.");
          setConfirmCompleteOpen(false);
          return;
        }
        trackEvent("group_complete", { visibility: group.visibility });
        setConfirmCompleteOpen(false);
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.rpc("complete_robaeya_group", {
        p_group_id: group.id,
      });
      if (error) {
        setActionError(translateError(error.message));
        setConfirmCompleteOpen(false);
        return;
      }
      trackEvent("group_complete", { visibility: group.visibility });
      setConfirmCompleteOpen(false);
      router.refresh();
    } catch {
      setActionError("تعذر إتمام المجموعة. تحقق من اتصالك بالإنترنت.");
      setConfirmCompleteOpen(false);
    } finally {
      setActionLoading(false);
    }
  };

  const handleLeaveOrCancel = async () => {
    setActionLoading(true);
    setActionError(null);
    try {
      if (IS_LOCAL_MODE) {
        const res = await fetch("/api/local/groups/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "leaveOrCancel",
            groupId: group.id,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setActionError(data.error ?? "تعذر تنفيذ العملية.");
          setConfirmLeaveOpen(false);
          return;
        }
        router.push("/groups");
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.rpc("leave_or_cancel_group", {
        p_group_id: group.id,
      });
      if (error) {
        setActionError(translateError(error.message));
        setConfirmLeaveOpen(false);
        return;
      }
      router.push("/groups");
      router.refresh();
    } catch {
      setActionError("تعذر تنفيذ العملية. تحقق من اتصالك بالإنترنت.");
      setConfirmLeaveOpen(false);
    } finally {
      setActionLoading(false);
    }
  };

  const copyTextSafe = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const triggerCopiedState = () => {
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyInvite = async () => {
    if (!group.invite_code) return;
    const ok = await copyTextSafe(group.invite_code);
    if (ok) triggerCopiedState();
  };

  const canShareGroup =
    isUpcoming && !isSolo && (group.visibility === "public" || isMember);
  const includeInviteInShare =
    group.visibility === "private" && isMember && Boolean(group.invite_code);

  const handleShareGroup = async () => {
    trackEvent("share_native", { visibility: group.visibility });
    const { title, text, url, fullMessage } = buildGroupShareMessage(
      group,
      window.location.origin,
      includeInviteInShare
    );

    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return; // User cancelled share sheet
        }
      }
    }
    const ok = await copyTextSafe(fullMessage);
    if (ok) {
      setShareCopied(true);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      shareTimerRef.current = setTimeout(() => setShareCopied(false), 2500);
    }
  };

  const handleWhatsAppShare = () => {
    trackEvent("share_whatsapp", { visibility: group.visibility });
    const { fullMessage } = buildGroupShareMessage(
      group,
      window.location.origin,
      includeInviteInShare
    );
    window.open(
      buildWhatsAppShareUrl(fullMessage),
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleDownloadCalendar = () => {
    trackEvent("calendar_download", { visibility: group.visibility });
    downloadGroupIcs(group, window.location.origin);
    setCalendarSaved(true);
    if (calendarTimerRef.current) clearTimeout(calendarTimerRef.current);
    calendarTimerRef.current = setTimeout(() => setCalendarSaved(false), 2500);
  };

  return (
    <div
      className={
        isSolo
          ? "mx-auto max-w-3xl space-y-5"
          : "grid grid-cols-1 gap-6 lg:grid-cols-12"
      }
    >
      {/* Main Details Column */}
      <div className={isSolo ? "space-y-5" : "space-y-5 lg:col-span-7"}>
        {/* Header Card */}
        <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                isUpcoming
                  ? "bg-emerald-100 text-emerald-900"
                  : isAwaitingClose
                    ? "bg-amber-100 text-amber-900"
                    : group.status === "completed"
                      ? "bg-amber-100 text-amber-900"
                      : lifecycle.phase === "cancelled"
                        ? "bg-red-100 text-red-800"
                        : "bg-stone-200 text-stone-700"
              }`}
            >
              {isUpcoming
                ? isSolo
                  ? "رباعية نشطة"
                  : "مجموعة نشطة"
                : isAwaitingClose
                  ? <span suppressHydrationWarning>بدأت — بانتظار الإغلاق ({lifecycle.hoursRemainingToClose} س)</span>
                  : group.status === "completed"
                    ? "مكتملة بحمد الله ✓"
                    : lifecycle.phase === "cancelled"
                      ? "ملغاة"
                      : "منتهية"}
            </span>

            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
              <Clock className="h-3.5 w-3.5" />
              <span>{formatPrayerTime(group.prayer_time)}</span>
            </span>

            <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-700">
              {isSolo ? (
                <>
                  <User className="h-3.5 w-3.5 text-amber-600" />
                  <span>رباعية فردية</span>
                </>
              ) : group.visibility === "private" ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                  <span>مقفولة</span>
                </>
              ) : (
                <>
                  <Globe className="h-3.5 w-3.5 text-emerald-700" />
                  <span>مفتوحة</span>
                </>
              )}
            </span>

            {isApprovalMode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200/70">
                <UserCheck className="h-3.5 w-3.5 text-amber-600" />
                <span>بموافقة المنشئ</span>
              </span>
            )}
          </div>

          <h1 className="text-xl font-extrabold text-emerald-950 sm:text-2xl">
            {group.mosque_name}
          </h1>
          {group.mosque_address && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-stone-500 sm:text-sm">
              <MapPin className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{group.mosque_address}</span>
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2.5 text-sm font-semibold text-stone-700">
            <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-stone-50 px-3 py-2 text-xs font-bold">
              <Calendar className="h-4 w-4 text-emerald-700" />
              <span>{formatArabicDate(group.event_date)}</span>
            </span>

            {isUpcoming && (
              <button
                type="button"
                onClick={handleDownloadCalendar}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-900"
              >
                {calendarSaved ? (
                  <Check aria-hidden="true" className="h-4 w-4 text-emerald-700" />
                ) : (
                  <CalendarPlus aria-hidden="true" className="h-4 w-4 text-emerald-700" />
                )}
                <span>{calendarSaved ? "تم التنزيل" : "أضف للتقويم"}</span>
              </button>
            )}

            {canShareGroup && (
              <>
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  aria-label="مشاركة المجموعة عبر واتساب"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
                >
                  <MessageCircle aria-hidden="true" className="h-4 w-4 text-emerald-700" />
                  <span>واتساب</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareGroup}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition hover:border-emerald-300 hover:bg-stone-50"
                >
                  {shareCopied ? (
                    <Check aria-hidden="true" className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <Share2 aria-hidden="true" className="h-4 w-4 text-emerald-700" />
                  )}
                  <span>{shareCopied ? "تم النسخ" : "مشاركة"}</span>
                </button>
              </>
            )}

            <span className="sr-only" role="status" aria-live="polite">
              {calendarSaved
                ? "تم تنزيل ملف التقويم بنجاح"
                : shareCopied
                  ? "تم نسخ رسالة الدعوة بنجاح"
                  : copied
                    ? "تم نسخ كود الدعوة بنجاح"
                    : ""}
            </span>
          </div>

          {/* Click-to-load interactive mosque map (saves ~45–90 MB WebGL/Worker RAM on low-memory devices) */}
          {showInteractiveMap ? (
            <MosqueLocationMap
              mosqueName={group.mosque_name}
              lat={group.mosque_lat}
              lng={group.mosque_lng}
              googleMapsUrl={googleMapsUrl}
              onClose={() => setShowInteractiveMap(false)}
            />
          ) : (
            <div className="relative mt-4 overflow-hidden rounded-2xl border border-stone-200/90 bg-stone-50/90 p-4">
              {/* Lightweight pure-CSS subtle map-grid motif (zero images / zero RAM) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.35]"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgba(16, 185, 129, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(16, 185, 129, 0.14) 1px, transparent 1px)",
                  backgroundSize: "24px 24px",
                }}
              />
              <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-800 shadow-xs">
                    <MapPin aria-hidden="true" className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-emerald-950">
                      {group.mosque_name}
                    </p>
                    <p className="truncate text-xs text-stone-600">
                      {group.mosque_address || "اضغط لعرض موقع المسجد على الخريطة"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInteractiveMap(true)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 shadow-xs transition hover:border-emerald-300 hover:bg-emerald-50/70 sm:flex-initial"
                  >
                    <Map aria-hidden="true" className="h-4 w-4 text-emerald-700" />
                    <span>عرض الخريطة</span>
                  </button>
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-900 sm:flex-initial"
                  >
                    <Navigation aria-hidden="true" className="h-4 w-4" />
                    <span>الاتجاهات في جوجل ماب</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {group.description && (
            <div className="mt-5 rounded-2xl border border-stone-100 bg-[#faf8f5] p-4">
              <p className="mb-1 text-xs font-bold text-emerald-900">
                خطة باقي أعمال الرباعية
              </p>
              <p className="whitespace-pre-wrap text-sm leading-7 text-stone-700">
                {group.description}
              </p>
            </div>
          )}

          {/* Private Invite Code Box (visible to members) */}
          {group.visibility === "private" && group.invite_code && isMember && (
            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
              <p className="text-xs font-bold text-amber-900">
                كود دعوة المجموعة المقفولة
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span
                  dir="ltr"
                  className="rounded-xl bg-white px-4 py-2 font-mono text-lg font-extrabold tracking-widest text-amber-900 ring-1 ring-amber-200"
                >
                  {group.invite_code}
                </span>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-stone-800 ring-1 ring-stone-200 transition hover:bg-stone-50"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>{copied ? "تم النسخ" : "نسخ الكود"}</span>
                </button>
              </div>
            </div>
          )}

          {/* Completed Celebration Banner */}
          {group.status === "completed" && (
            <div className="mt-5 flex flex-col gap-3.5 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-amber-950">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold">
                    {isSolo
                      ? "تقبّل الله منك! تم إتمام رباعيتك الفردية وإغلاقها"
                      : "تقبّل الله منكم! تم إتمام هذه الرباعية وإغلاق المجموعة"}
                  </p>
                  <p className="mt-0.5 text-xs text-amber-800">
                    {isSolo
                      ? "نسأل الله أن يتقبّل منك صالح الأعمال، ويمكنك الآن التخطيط لرباعية أخرى في يوم جديد."
                      : "تمت إضافة +1 لرصيد الرباعيات المكتملة لكل أعضاء المجموعة كعلامة موثوقية."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end border-t border-amber-200/70 pt-3">
                <StatusCardButton
                  isSolo={isSolo}
                  eventDateLabel={formatArabicDate(group.event_date)}
                />
              </div>
            </div>
          )}

          {/* 48-hour closing reminder banner for creator once group start time passes */}
          {isAwaitingClose && isCreator && (
            <div
              role="status"
              className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-amber-950"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white">
                <Clock aria-hidden="true" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p suppressHydrationWarning className="text-sm font-extrabold">
                  {isSolo
                    ? `مرّ موعد رباعيتك — بانتظار تأكيد الإغلاق خلال ${lifecycle.hoursRemainingToClose} ساعة`
                    : `مرّ موعد المجموعة — بانتظار تأكيد الإغلاق خلال ${lifecycle.hoursRemainingToClose} ساعة`}
                </p>
                <p className="mt-0.5 text-xs leading-5 text-amber-800">
                  {isSolo
                    ? "بمجرد إتمام الأعمال اضغط «تم إتمام الرباعية ✓» أدناه لتسجيلها كمكتملة. إذا لم تُغلق خلال ٤٨ ساعة من موعدها ستُلغى تلقائياً."
                    : "بمجرد إتمام الأعمال اضغط «تم إتمام الرباعية ✓» أدناه لتُحتسب في رصيد الأعضاء. إذا لم تُغلق خلال ٤٨ ساعة من موعدها ستُلغى تلقائياً دون احتساب."}
                </p>
              </div>
            </div>
          )}

          {isAwaitingClose && !isMember && (
            <div
              role="status"
              className="mt-5 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs font-bold text-stone-700"
            >
              بدأ موعد هذه المجموعة بالفعل — لم يعد متاحاً الانضمام إليها.
            </div>
          )}

          {/* Action Buttons */}
          {actionError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
            >
              {actionError}
            </div>
          )}

          <div className="mt-5 flex flex-col flex-wrap gap-2.5 sm:flex-row">
            {isUpcoming &&
              !isMember &&
              isApprovalMode &&
              myJoinRequestStatus === "pending" && (
                <div className="flex flex-1 flex-col gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                    <Hourglass className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      طلب انضمامك قيد مراجعة منشئ المجموعة — سيصلك إشعار عند الرد.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setConfirmCancelRequestOpen(true);
                    }}
                    disabled={actionLoading}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-red-200 bg-white px-3.5 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                  >
                    إلغاء الطلب
                  </button>
                </div>
              )}

            {isUpcoming &&
              !isMember &&
              !isFull &&
              !blockedFromJoining &&
              !(isApprovalMode && myJoinRequestStatus === "pending") && (
                <div className="flex flex-1 flex-col gap-2">
                  {isApprovalMode && myJoinRequestStatus === "rejected" && (
                    <p className="text-xs font-semibold text-stone-500">
                      لم يتم قبول طلبك السابق لهذه المجموعة — يمكنك إرسال طلب جديد أو اختيار مجموعة أخرى.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleJoinClick}
                    disabled={actionLoading}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
                  >
                    {isApprovalMode ? (
                      <UserCheck className="h-4 w-4 text-amber-300" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    <span>
                      {isApprovalMode ? "إرسال طلب انضمام" : "انضم إلى المجموعة"}
                    </span>
                  </button>
                </div>
              )}

            {isUpcoming && !isMember && sameDayOtherGroup && (
              <div className="flex flex-1 flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  أنت بالفعل عضو في مجموعة نشطة أخرى في نفس هذا اليوم.
                </span>
                <Link
                  href={`/groups/${sameDayOtherGroup.id}`}
                  className="font-bold text-emerald-800 underline"
                >
                  عرض مجموعة هذا اليوم
                </Link>
              </div>
            )}

            {isUpcoming && !isMember && !sameDayOtherGroup && reachedMaxThree && (
              <div className="flex flex-1 flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  وصلت للحد الأقصى (٣ مجموعات نشطة في أيام مختلفة).
                </span>
                <Link
                  href="/my-group"
                  className="font-bold text-emerald-800 underline"
                >
                  عرض مجموعاتي
                </Link>
              </div>
            )}

            {isUpcoming && !isMember && isFull && (
              <div className="flex-1 rounded-xl bg-stone-100 px-4 py-3 text-center text-xs font-bold text-stone-600">
                اكتمل عدد أفراد هذه المجموعة ({group.max_members} / {group.max_members})
              </div>
            )}

            {isActive && isCreator && (
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setConfirmCompleteOpen(true);
                }}
                disabled={actionLoading}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-900 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4 text-amber-300" />
                <span>تم إتمام الرباعية ✓</span>
              </button>
            )}

            {isUpcoming && isCreator && (
              <button
                type="button"
                onClick={handleOpenEdit}
                disabled={actionLoading}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-60"
              >
                <Pencil className="h-4 w-4" />
                <span>{isSolo ? "تعديل البيانات" : "تعديل بيانات المجموعة"}</span>
              </button>
            )}

            {((isActive && isCreator) || (isUpcoming && isMember && !isCreator)) && (
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(true)}
                disabled={actionLoading}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
              >
                {isCreator ? (
                  <XCircle className="h-4 w-4" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                <span>
                  {isSolo
                    ? "إلغاء الرباعية"
                    : isCreator
                      ? "إلغاء المجموعة"
                      : "مغادرة المجموعة"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Pending Join Requests Card (Creator only, Group approval mode, before start time) */}
        {isUpcoming && isCreator && !isSolo && pendingRequests.length > 0 && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-xs sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-extrabold text-amber-950">
                  طلبات الانضمام المعلّقة ({pendingRequests.length})
                </h2>
              </div>
              <span className="text-[11px] font-bold text-amber-800">
                المقاعد المتبقية: {Math.max(0, group.max_members - members.length)}
              </span>
            </div>

            <div className="space-y-2.5">
              {pendingRequests.map((req) => {
                const reqName = req.profile?.full_name ?? "عضو رباعية";
                const reqScore = req.profile?.completed_count ?? 0;
                return (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-sm font-extrabold text-amber-900">
                        {reqName.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-stone-900">
                          {reqName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                          {reqScore > 0 ? (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                              <Award className="h-3 w-3 text-amber-600" />
                              <span>{formatCompletedScore(reqScore)}</span>
                            </span>
                          ) : (
                            <span className="text-stone-400">مستخدم جديد</span>
                          )}
                          <span
                            suppressHydrationWarning
                            className="text-stone-400"
                          >
                            • {formatRelativeTime(req.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={actionLoading || isFull}
                        onClick={() => {
                          setActionError(null);
                          setPendingDecision({ request: req, decision: "approve" });
                        }}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-900 disabled:opacity-50 sm:flex-initial"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>قبول</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => {
                          setActionError(null);
                          setPendingDecision({ request: req, decision: "reject" });
                        }}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50 sm:flex-initial"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>رفض</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Members Card (Group mode only) */}
        {!isSolo && (
        <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-emerald-700" />
              <h2 className="text-base font-extrabold text-emerald-950">
                أعضاء المجموعة ({members.length} / {group.max_members})
              </h2>
            </div>
          </div>

          {currentUserId ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {members.map((member) => {
                const name = member.profile?.full_name ?? "عضو رباعية";
                const score = member.profile?.completed_count ?? 0;
                const memberRating = formatRatingSummary(
                  member.profile?.rating_sum,
                  member.profile?.rating_count
                );
                return (
                  <div
                    key={member.user_id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-stone-100 bg-stone-50/80 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-sm font-extrabold text-emerald-900">
                        {name.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-bold text-stone-800">
                          {name}
                        </span>
                        {(score > 0 || memberRating) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-bold text-amber-700">
                            {score > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Award className="h-3 w-3 shrink-0 text-amber-600" />
                                <span>{formatCompletedScore(score)}</span>
                              </span>
                            )}
                            {memberRating && (
                              <span className="inline-flex items-center gap-0.5">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                                <span dir="ltr">{memberRating.avg}</span>
                              </span>
                            )}
                          </div>
                        )}
                        {isMember && member.profile?.phone && (
                          <a
                            href={`tel:${member.profile.phone}`}
                            dir="ltr"
                            className="mt-0.5 inline-flex items-center gap-1 py-1.5 text-[11px] font-semibold text-emerald-800 hover:underline"
                          >
                            <Phone className="h-3 w-3 shrink-0" />
                            <span>{member.profile.phone}</span>
                          </a>
                        )}
                      </div>
                    </div>
                    {member.role === "creator" && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        <Crown className="h-3 w-3" />
                        <span>المنشئ</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-dashed border-stone-200 bg-stone-50/70 p-4 text-center sm:flex-row sm:text-right">
              <div className="flex items-center gap-2.5 text-xs text-stone-600">
                <Lock className="h-4 w-4 shrink-0 text-stone-400" />
                <span>
                  أسماء أعضاء المجموعة محفوظة للخصوصية — سجّل الدخول لعرض الأسماء والانضمام.
                </span>
              </div>
              <Link
                href={`/login?next=${encodeURIComponent(`/groups/${group.id}`)}`}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
              >
                تسجيل الدخول
              </Link>
            </div>
          )}
        </div>
        )}

        {/* Post-Group 5-Star Member Ratings Card (Members only, after group finishes) */}
        {isMember && currentUserId && isFinishedForRating && (
          <MemberRatingsCard
            groupId={group.id}
            currentUserId={currentUserId}
            members={members}
            mySubmittedRatings={mySubmittedRatings}
            receivedRatings={receivedRatings}
          />
        )}

        {/* Interactive 4 Deeds Tracker Card (Members only — hidden for guests & non-members) */}
        {isMember && currentUserId && (
        <div className="rounded-3xl border border-emerald-900/10 bg-emerald-950 p-5 text-white shadow-xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-amber-300">
                متابعة أعمال الرباعية الأربعة
              </h2>
              <p className="mt-0.5 text-[11px] text-emerald-200/80">
                اضغط على كل عمل عند إتمامه لمتابعة تقدمك اليوم
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-xs font-extrabold text-amber-300">
              {checkedDeeds.length} / 4
            </span>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-amber-400 transition-all duration-300"
              style={{ width: `${(checkedDeeds.length / 4) * 100}%` }}
            />
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ROBAYA_CHECKLIST.map((item, idx) => {
              const done = checkedDeeds.includes(idx);
              return (
                <button
                  key={item}
                  type="button"
                  disabled={!isActive}
                  onClick={() => toggleDeed(idx)}
                  className={`flex min-h-[46px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-right text-xs font-semibold transition active:scale-[0.98] disabled:cursor-default disabled:opacity-80 ${
                    done
                      ? "bg-emerald-800/90 text-white ring-1 ring-amber-400/60"
                      : "bg-white/10 text-emerald-50 hover:bg-white/15"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold transition ${
                      done
                        ? "bg-amber-400 text-emerald-950"
                        : "bg-white/20 text-white"
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                  </span>
                  <span className={done ? "line-through opacity-85" : ""}>
                    {item}
                  </span>
                </button>
              );
            })}
          </div>

          {checkedDeeds.length === 4 && (
            <div className="mt-3.5 rounded-xl bg-amber-400/20 px-3.5 py-2.5 text-center text-xs font-extrabold text-amber-200 ring-1 ring-amber-400/40">
              تقبّل الله منكم! أتممت أعمال الرباعية الأربعة بحمد الله.
            </div>
          )}
        </div>
        )}
      </div>

      {/* Coordination Comments Column (Group mode only) */}
      {!isSolo && (
        <div className="lg:col-span-5">
          {isMember && currentUserId ? (
            <GroupComments
              groupId={group.id}
              currentUserId={currentUserId}
              currentUserName={currentUserName}
              isCreator={isCreator}
              isActive={isActive}
              initialComments={initialComments}
            />
          ) : (
            <div className="rounded-3xl border border-stone-200/90 bg-white p-6 text-center shadow-xs">
              <Lock className="mx-auto h-8 w-8 text-stone-400" />
              <h2 className="mt-3 text-base font-extrabold text-stone-800">
                تعليقات التنسيق للأعضاء فقط
              </h2>
              <p className="mt-1 text-xs leading-6 text-stone-500">
                انضم إلى المجموعة لتتمكن من رؤية تعليقات التنسيق والمشاركة في الترتيب مع باقي الأعضاء.
              </p>
            </div>
          )}
        </div>
      )}
      {/* Edit Group Modal (Mosque & Date are locked / read-only) */}
      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-group-title"
          onClick={() => {
            if (!editSaving) setEditOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <form
            onSubmit={handleRequestSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="pb-safe max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-950">
                <Pencil className="h-5 w-5 text-emerald-700" />
                <h3 id="edit-group-title" className="text-base font-extrabold">
                  تعديل بيانات المجموعة
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                disabled={editSaving}
                aria-label="إغلاق"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Locked Mosque & Date Display */}
            <div className="space-y-1.5 rounded-2xl border border-stone-200 bg-stone-100/80 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-500">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>المسجد وتاريخ اليوم (لا يمكن تعديلهما بعد الإنشاء)</span>
              </div>
              <p className="truncate text-sm font-extrabold text-stone-800">
                {group.mosque_name}
              </p>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-stone-600">
                <Calendar className="h-3.5 w-3.5 text-emerald-700" />
                <span>{formatArabicDate(group.event_date)}</span>
              </p>
            </div>

            {/* Prayer time */}
            <div>
              <span className="mb-1 block text-xs font-bold text-stone-700">
                ميعاد صلاة الجنازة
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: "dhuhr", label: "☀️ صلاة الظهر" },
                    { value: "asr", label: "🌇 صلاة العصر" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setEditPrayer(opt.value)}
                    className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                      editPrayer === opt.value
                        ? "border-emerald-800 bg-emerald-800 text-white"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Max members & Visibility (Group mode only) */}
            {!isSolo && (
              <>
                <div>
                  <span className="mb-1 block text-xs font-bold text-stone-700">
                    الحد الأقصى للأفراد (العدد الحالي: {members.length})
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {[2, 3, 4, 5].map((num) => {
                      const disabled = num < minEditableMembers;
                      return (
                        <button
                          key={num}
                          type="button"
                          disabled={disabled}
                          onClick={() => setEditMaxMembers(num)}
                          className={`min-h-[42px] rounded-xl border text-sm font-extrabold transition ${
                            editMaxMembers === num
                              ? "border-emerald-800 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-700/20"
                              : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                          } disabled:cursor-not-allowed disabled:opacity-35`}
                        >
                          {num}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-xs font-bold text-stone-700">
                    نوع المجموعة
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditVisibility("public")}
                      className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition ${
                        editVisibility === "public"
                          ? "border-emerald-800 bg-emerald-50 text-emerald-950"
                          : "border-stone-200 bg-white text-stone-600"
                      }`}
                    >
                      <Globe className="h-4 w-4 text-emerald-700" />
                      <span>مفتوحة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditVisibility("private")}
                      className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition ${
                        editVisibility === "private"
                          ? "border-amber-600 bg-amber-50 text-amber-950"
                          : "border-stone-200 bg-white text-stone-600"
                      }`}
                    >
                      <Lock className="h-4 w-4 text-amber-600" />
                      <span>مقفولة بكود</span>
                    </button>
                  </div>
                </div>

                {editVisibility === "public" && (
                  <div>
                    <span className="mb-1 block text-xs font-bold text-stone-700">
                      طريقة الانضمام للمجموعة المفتوحة
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditJoinMode("instant")}
                        className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition ${
                          editJoinMode === "instant"
                            ? "border-emerald-800 bg-emerald-50 text-emerald-950"
                            : "border-stone-200 bg-white text-stone-600"
                        }`}
                      >
                        <Users className="h-3.5 w-3.5 text-emerald-700" />
                        <span>انضمام مباشر</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditJoinMode("approval")}
                        className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition ${
                          editJoinMode === "approval"
                            ? "border-amber-600 bg-amber-50 text-amber-950"
                            : "border-stone-200 bg-white text-stone-600"
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5 text-amber-600" />
                        <span>بموافقة المنشئ</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Description */}
            <div>
              <label
                htmlFor="editDesc"
                className="mb-1 block text-xs font-bold text-stone-700"
              >
                خطة باقي الرباعية
              </label>
              <textarea
                id="editDesc"
                rows={3}
                maxLength={1000}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white p-3 text-sm leading-6 text-stone-900 outline-none focus:border-emerald-700"
              />
            </div>

            {editError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
              >
                {editError}
              </p>
            )}

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
              <button
                type="submit"
                disabled={editSaving}
                className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-emerald-900 disabled:opacity-60"
              >
                {editSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>حفظ التعديلات</span>
              </button>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                disabled={editSaving}
                className="flex min-h-[46px] items-center justify-center rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Join / Request Join Group Modal */}
      <ConfirmModal
        open={confirmJoinOpen}
        title={isApprovalMode ? "تأكيد إرسال طلب الانضمام" : "تأكيد الانضمام للمجموعة"}
        description={
          <div className="space-y-2">
            <p>
              {isApprovalMode ? "هل تريد إرسال طلب انضمام إلى مجموعة " : "هل تريد الانضمام إلى مجموعة "}
              <strong className="text-emerald-950">{group.mosque_name}</strong>{" "}
              يوم{" "}
              <strong className="text-emerald-950">
                {formatArabicDate(group.event_date)}
              </strong>{" "}
              ({formatPrayerTime(group.prayer_time)})؟
            </p>
            <p className="text-xs text-stone-500">
              {isApprovalMode
                ? "سيصل طلبك لمنشئ المجموعة ليقبله أو يرفضه (يمكنك إرسال حتى ٥ طلبات معلّقة، وبمجرد قبولك في يوم معين تُغلق تلقائياً باقي طلباتك لنفس اليوم)."
                : "ملاحظة: يمكنك الانضمام لرباعية واحدة فقط في كل يوم (بحد أقصى ٣ رباعيات نشطة في أيام مختلفة)."}
            </p>
          </div>
        }
        confirmLabel={isApprovalMode ? "نعم، إرسال طلب الانضمام" : "نعم، تأكيد الانضمام"}
        loading={actionLoading}
        onConfirm={handleConfirmJoin}
        onCancel={() => setConfirmJoinOpen(false)}
      />

      {/* Confirm Cancel Own Join Request Modal */}
      <ConfirmModal
        open={confirmCancelRequestOpen}
        title="تأكيد إلغاء طلب الانضمام"
        description={`هل تريد إلغاء طلب انضمامك المعلّق إلى مجموعة «${group.mosque_name}»؟`}
        confirmLabel="نعم، إلغاء الطلب"
        variant="danger"
        loading={actionLoading}
        onConfirm={handleConfirmCancelRequest}
        onCancel={() => setConfirmCancelRequestOpen(false)}
      />

      {/* Confirm Creator Approve / Reject Join Request Modal */}
      <ConfirmModal
        open={Boolean(pendingDecision)}
        title={
          pendingDecision?.decision === "approve"
            ? "تأكيد قبول طلب الانضمام"
            : "تأكيد رفض طلب الانضمام"
        }
        description={
          pendingDecision?.decision === "approve" ? (
            <p>
              هل تريد قبول{" "}
              <strong className="text-emerald-950">
                {pendingDecision.request.profile?.full_name ?? "المتقدم"}
              </strong>{" "}
              كعضو في المجموعة؟ سيصله إشعار بالقبول وتُغلق تلقائياً باقي طلباته المرسلة لنفس هذا اليوم.
            </p>
          ) : (
            <p>
              هل تريد رفض طلب انضمام{" "}
              <strong className="text-emerald-950">
                {pendingDecision?.request.profile?.full_name ?? "المتقدم"}
              </strong>
              ؟
            </p>
          )
        }
        confirmLabel={
          pendingDecision?.decision === "approve" ? "نعم، قبول العضو ✓" : "نعم، رفض الطلب"
        }
        variant={pendingDecision?.decision === "approve" ? "primary" : "danger"}
        loading={actionLoading}
        onConfirm={handleConfirmRespondRequest}
        onCancel={() => setPendingDecision(null)}
      />

      {/* Confirm Complete Group / Solo Modal (One-time action) */}
      <ConfirmModal
        open={confirmCompleteOpen}
        title={
          isSolo
            ? "تأكيد إتمام الرباعية الفردية"
            : "تأكيد إتمام الرباعية وإغلاق المجموعة"
        }
        description={
          <div className="space-y-2">
            <p>
              {isSolo ? (
                <>
                  هل أتممت بحمد الله أعمال الرباعية في{" "}
                  <strong className="text-emerald-950">{group.mosque_name}</strong>؟
                </>
              ) : (
                <>
                  هل تم بحمد الله إتمام أعمال الرباعية مع أعضاء مجموعة{" "}
                  <strong className="text-emerald-950">{group.mosque_name}</strong>؟
                </>
              )}
            </p>
            <p className="text-xs text-stone-500">
              {isSolo ? (
                <>
                  هذا الإجراء يتم <strong>مرة واحدة فقط</strong>: سيتم إغلاق رباعيتك الفردية كمكتملة وتحرير اليوم في حسابك (رصيد الموثوقية الجماعي يُحتسب للمجموعات فقط).
                </>
              ) : (
                <>
                  هذا الإجراء يتم <strong>مرة واحدة فقط</strong>: سيتم إغلاق المجموعة كمكتملة وإضافة{" "}
                  <strong>+1</strong> لرصيد الرباعيات المكتملة لكل عضو حالياً في المجموعة (
                  {members.length} {members.length === 1 ? "عضو" : "أعضاء"}) كعلامة موثوقية.
                </>
              )}
            </p>
          </div>
        }
        confirmLabel="نعم، تم إتمام الرباعية ✓"
        loading={actionLoading}
        onConfirm={handleConfirmComplete}
        onCancel={() => setConfirmCompleteOpen(false)}
      />

      {/* Confirm Save Group Edit Modal */}
      <ConfirmModal
        open={confirmSaveEditOpen}
        title="تأكيد حفظ التعديلات"
        description={
          isSolo
            ? "سيتم حفظ التعديلات على رباعيتك الفردية. هل تريد المتابعة؟"
            : "سيتم تحديث بيانات المجموعة وإرسال إشعار بالتعديل إلى باقي أفراد المجموعة. هل تريد المتابعة؟"
        }
        confirmLabel="نعم، حفظ التعديلات"
        loading={editSaving}
        onConfirm={handleConfirmSaveEdit}
        onCancel={() => setConfirmSaveEditOpen(false)}
      />

      {/* Confirm Cancel / Leave Modal */}
      <ConfirmModal
        open={confirmLeaveOpen}
        title={
          isSolo
            ? "تأكيد إلغاء الرباعية الفردية"
            : isCreator
              ? "تأكيد إلغاء المجموعة"
              : "تأكيد مغادرة المجموعة"
        }
        description={
          isSolo
            ? `هل أنت متأكد من إلغاء رباعيتك الفردية في «${group.mosque_name}»؟ سيتم تحرير هذا اليوم لتتمكن من إنشاء أو دخول رباعية أخرى.`
            : isCreator
              ? `هل أنت متأكد من إلغاء مجموعة «${group.mosque_name}» بالكامل؟ سيتم إغلاق المجموعة وتحرير جميع الأعضاء ليتمكنوا من الانضمام لمجموعات أخرى.`
              : `هل أنت متأكد من مغادرة مجموعة «${group.mosque_name}»؟`
        }
        confirmLabel={
          isSolo
            ? "نعم، إلغاء الرباعية"
            : isCreator
              ? "نعم، إلغاء المجموعة"
              : "نعم، مغادرة المجموعة"
        }
        variant="danger"
        loading={actionLoading}
        onConfirm={handleLeaveOrCancel}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </div>
  );
}
