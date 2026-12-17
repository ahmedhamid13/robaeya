"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Clock,
  Lightbulb,
  MessageSquarePlus,
  Send,
  ShieldAlert,
} from "lucide-react";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { trackEvent } from "@/lib/analytics";
import type {
  FeedbackCategory,
  FeedbackStatus,
  UserFeedbackItem,
} from "@/types/database";

interface FeedbackClientProps {
  initialItems: UserFeedbackItem[];
}

const CATEGORIES: Array<{
  id: FeedbackCategory;
  label: string;
  hint: string;
  icon: typeof Bug;
}> = [
  {
    id: "feature",
    label: "طلب تحسين أو ميزة",
    hint: "فكرة تجعل التطبيق أسهل وأنفع",
    icon: Lightbulb,
  },
  {
    id: "bug",
    label: "شكوى أو مشكلة تقنية",
    hint: "عطل أو خطأ واجهته أثناء الاستخدام",
    icon: Bug,
  },
  {
    id: "abuse",
    label: "بلاغ عن سوء استخدام",
    hint: "سلوك غير لائق أو مجموعة مخالفة",
    icon: ShieldAlert,
  },
];

const CATEGORY_BADGE: Record<
  FeedbackCategory,
  { label: string; className: string }
> = {
  feature: {
    label: "اقتراح تحسين",
    className: "border-emerald-200 bg-emerald-50 text-emerald-900",
  },
  bug: {
    label: "مشكلة تقنية",
    className: "border-amber-200 bg-amber-50 text-amber-900",
  },
  abuse: {
    label: "بلاغ سوء استخدام",
    className: "border-red-200 bg-red-50 text-red-900",
  },
};

const STATUS_BADGE: Record<
  FeedbackStatus,
  { label: string; className: string }
> = {
  new: {
    label: "جديد",
    className: "bg-stone-100 text-stone-700",
  },
  reviewed: {
    label: "قيد المراجعة",
    className: "bg-amber-100 text-amber-900",
  },
  resolved: {
    label: "تم الحل",
    className: "bg-emerald-100 text-emerald-900",
  },
};

function formatDateTimeAr(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      timeZone: "Africa/Cairo",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function FeedbackClient({ initialItems }: FeedbackClientProps) {
  const [items, setItems] = useState<UserFeedbackItem[]>(initialItems);
  const [category, setCategory] = useState<FeedbackCategory>("feature");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<
    "subject" | "message" | "form" | null
  >(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const subjectRef = useRef<HTMLInputElement | null>(null);
  const messageRef = useRef<HTMLTextAreaElement | null>(null);

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || submittingRef.current) return;
    setError(null);
    setErrorField(null);
    setSuccessMsg(null);

    const cleanSub = subject.trim();
    const cleanMsg = message.trim();
    if (cleanSub.length < 4 || cleanSub.length > 120) {
      setError("يرجى كتابة عنوان مختصر بين ٤ و١٢٠ حرفاً.");
      setErrorField("subject");
      subjectRef.current?.focus();
      return;
    }
    if (cleanMsg.length < 10 || cleanMsg.length > 1500) {
      setError("يرجى توضيح التفاصيل بين ١٠ و١٥٠٠ حرف.");
      setErrorField("message");
      messageRef.current?.focus();
      return;
    }

    setConfirmOpen(true);
  };

  const getSafeReferrerPath = (): string => {
    try {
      if (typeof document !== "undefined" && document.referrer) {
        const parsed = new URL(document.referrer);
        if (parsed.origin === window.location.origin) {
          return parsed.pathname.slice(0, 200) || "/feedback";
        }
      }
    } catch {
      // Ignore invalid referrer URL
    }
    return "/feedback";
  };

  const handleConfirmSubmit = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setErrorField(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          subject: subject.trim(),
          message: message.trim(),
          pagePath: getSafeReferrerPath(),
        }),
      });
      const data = (await res.json()) as {
        item?: UserFeedbackItem;
        error?: string;
      };
      if (!res.ok || !data.item) {
        setError(data.error ?? "تعذر إرسال الرسالة. يرجى المحاولة مرة أخرى.");
        setErrorField("form");
        setConfirmOpen(false);
        return;
      }

      setItems((prev) => [data.item!, ...prev].slice(0, 20));
      setSubject("");
      setMessage("");
      setConfirmOpen(false);
      setSuccessMsg("تم استلام رسالتك بنجاح — شكراً لمساهمتك في تطوير رُبَاعِيَّة.");
      trackEvent("feedback_submit", { category });
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.");
      setErrorField("form");
      setConfirmOpen(false);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const activeCategoryObj =
    CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];

  return (
    <div className="space-y-6">
      <form
        noValidate
        onSubmit={handleRequestSubmit}
        className="space-y-5 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6"
      >
        <div>
          <p className="mb-2.5 text-sm font-bold text-stone-800">
            نوع الرسالة
          </p>
          <div
            role="group"
            aria-label="اختيار نوع الرسالة"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
          >
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  aria-pressed={active}
                  className={`flex min-h-[64px] items-start gap-2.5 rounded-2xl border p-3 text-right transition ${
                    active
                      ? "border-emerald-700 bg-emerald-50/90 ring-2 ring-emerald-700/15"
                      : "border-stone-200 bg-stone-50/70 hover:border-stone-300"
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      active
                        ? "bg-emerald-800 text-white"
                        : "bg-white text-stone-600 ring-1 ring-stone-200"
                    }`}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-emerald-950">
                      {cat.label}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-4 text-stone-500">
                      {cat.hint}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="feedback-subject"
              className="text-sm font-bold text-stone-800"
            >
              عنوان مختصر
            </label>
            <span className="text-[11px] font-semibold text-stone-500">
              {subject.trim().length} / 120
            </span>
          </div>
          <input
            ref={subjectRef}
            id="feedback-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={120}
            aria-invalid={errorField === "subject"}
            aria-describedby={
              errorField === "subject" ? "feedback-error" : undefined
            }
            placeholder={
              category === "bug"
                ? "مثال: مشكلة في عرض الخريطة على الموبايل"
                : category === "abuse"
                  ? "مثال: بلاغ عن مجموعة أو مستخدم مخالف"
                  : "مثال: إضافة تذكير قبل موعد الصلاة بساعة"
            }
            className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="feedback-message"
              className="text-sm font-bold text-stone-800"
            >
              التفاصيل
            </label>
            <span className="text-[11px] font-semibold text-stone-500">
              {message.trim().length} / 1500
            </span>
          </div>
          <textarea
            ref={messageRef}
            id="feedback-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={1500}
            rows={5}
            aria-invalid={errorField === "message"}
            aria-describedby={
              errorField === "message"
                ? "feedback-error feedback-rate-hint"
                : "feedback-rate-hint"
            }
            placeholder="اشرح لنا المشكلة أو الفكرة بوضوح حتى نتمكن من مراجعتها والعمل عليها..."
            className="w-full rounded-xl border border-stone-300 bg-white p-3.5 text-sm leading-6 text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
          <p id="feedback-rate-hint" className="mt-1 text-[11px] text-stone-500">
            الحد الأقصى ٥ رسائل كل ٢٤ ساعة للحفاظ على جودة المراجعة.
          </p>
        </div>

        {error && (
          <div
            id="feedback-error"
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900"
          >
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-900 disabled:opacity-60 sm:w-auto"
        >
          <Send aria-hidden="true" className="h-4 w-4" />
          <span>إرسال الرسالة</span>
        </button>
      </form>

      {/* Previous submissions list */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-emerald-950">
            <MessageSquarePlus aria-hidden="true" className="h-4 w-4 text-emerald-700" />
            <span>رسائلك السابقة ({items.length})</span>
          </h2>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 p-6 text-center text-xs text-stone-500">
            لم ترسل أي شكاوى أو اقتراحات بعد — يسعدنا دائماً سماع رأيك لتطوير التطبيق.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const catBadge =
                CATEGORY_BADGE[item.category] ?? CATEGORY_BADGE.feature;
              const statusBadge =
                STATUS_BADGE[item.status] ?? STATUS_BADGE.new;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${catBadge.className}`}
                      >
                        {catBadge.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>
                    <span
                      suppressHydrationWarning
                      className="inline-flex items-center gap-1 text-[11px] text-stone-500"
                    >
                      <Clock aria-hidden="true" className="h-3 w-3" />
                      <span>{formatDateTimeAr(item.created_at)}</span>
                    </span>
                  </div>
                  <h3 className="mt-2.5 break-words text-sm font-extrabold text-emerald-950">
                    {item.subject}
                  </h3>
                  <p className="mt-1 break-words whitespace-pre-wrap text-xs leading-6 text-stone-600">
                    {item.message}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmModal
        open={confirmOpen}
        title="تأكيد إرسال الرسالة"
        description={`سيتم إرسال رسالتك تحت تصنيف «${activeCategoryObj.label}» إلى فريق رُبَاعِيَّة لمراجعتها.`}
        confirmLabel="نعم، أرسل الآن"
        cancelLabel="تراجع"
        loading={submitting}
        onCancel={() => !submitting && setConfirmOpen(false)}
        onConfirm={handleConfirmSubmit}
      />
    </div>
  );
}
