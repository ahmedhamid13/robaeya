import { NextResponse } from "next/server";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetMyFeedback, localSubmitFeedback } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import type { FeedbackCategory, UserFeedbackItem } from "@/types/database";

const VALID_CATEGORIES = new Set<FeedbackCategory>(["bug", "feature", "abuse"]);

const CATEGORY_LABELS_AR: Record<FeedbackCategory, string> = {
  bug: "🐛 شكوى / مشكلة تقنية",
  feature: "✨ طلب تحسين / ميزة جديدة",
  abuse: "🛡️ بلاغ عن سوء استخدام",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function translateFeedbackError(raw: string): string {
  if (raw.includes("AUTH_REQUIRED")) return "يرجى تسجيل الدخول أولاً.";
  if (raw.includes("INVALID_CATEGORY")) return "نوع الرسالة غير صالح.";
  if (raw.includes("INVALID_SUBJECT_LENGTH")) {
    return "يجب أن يكون العنوان بين ٤ و١٢٠ حرفاً.";
  }
  if (raw.includes("INVALID_MESSAGE_LENGTH")) {
    return "يجب أن تكون التفاصيل بين ١٠ و١٥٠٠ حرف.";
  }
  if (raw.includes("FEEDBACK_RATE_LIMITED")) {
    return "وصلت للحد الأقصى للرسائل اليوم (٥ رسائل خلال ٢٤ ساعة).";
  }
  return "تعذر إرسال الرسالة حالياً. يرجى المحاولة مرة أخرى.";
}

async function notifyOwnerBestEffort(params: {
  category: FeedbackCategory;
  subject: string;
  message: string;
  userName: string;
  userEmail: string;
  pagePath: string | null;
}) {
  const tasks: Promise<unknown>[] = [];
  const categoryLabel = CATEGORY_LABELS_AR[params.category];

  // 1. Optional Telegram Bot instant alert (100% free & unlimited)
  const tgToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const tgChatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (tgToken && tgChatId) {
    const text = [
      `📩 رسالة جديدة في رُبَاعِيَّة`,
      `النوع: ${categoryLabel}`,
      `المستخدم: ${params.userName} (${params.userEmail})`,
      params.pagePath ? `الصفحة: ${params.pagePath}` : null,
      `العنوان: ${params.subject}`,
      ``,
      params.message,
    ]
      .filter((line) => line !== null)
      .join("\n");

    tasks.push(
      fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: tgChatId,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(4000),
      }).catch(() => undefined)
    );
  }

  // 2. Optional Resend Email alert (free 3,000 emails/month)
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const notifyEmail = process.env.FEEDBACK_NOTIFY_EMAIL?.trim();
  if (resendKey && notifyEmail) {
    const fromEmail =
      process.env.FEEDBACK_FROM_EMAIL?.trim() || "Robaeya <onboarding@resend.dev>";
    const html = `
      <div dir="rtl" style="font-family: sans-serif; line-height: 1.7; color: #1c1917;">
        <h2 style="color: #064e3b;">📩 رسالة جديدة في رُبَاعِيَّة</h2>
        <p><strong>النوع:</strong> ${escapeHtml(categoryLabel)}</p>
        <p><strong>المستخدم:</strong> ${escapeHtml(params.userName)} (${escapeHtml(params.userEmail)})</p>
        ${params.pagePath ? `<p><strong>الصفحة:</strong> <code>${escapeHtml(params.pagePath)}</code></p>` : ""}
        <p><strong>العنوان:</strong> ${escapeHtml(params.subject)}</p>
        <hr style="border: none; border-top: 1px solid #e7e5e4; margin: 16px 0;" />
        <p style="white-space: pre-wrap;">${escapeHtml(params.message)}</p>
      </div>
    `;

    tasks.push(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [notifyEmail],
          subject: `[رُبَاعِيَّة] ${categoryLabel}: ${params.subject}`,
          html,
        }),
        signal: AbortSignal.timeout(4000),
      }).catch(() => undefined)
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

export async function GET() {
  try {
    if (IS_LOCAL_MODE) {
      const localUser = await getLocalSessionUser();
      if (!localUser) {
        return NextResponse.json(
          { error: "يرجى تسجيل الدخول أولاً." },
          { status: 401 }
        );
      }
      return NextResponse.json({ items: localGetMyFeedback(localUser.id) });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول أولاً." },
        { status: 401 }
      );
    }

    const { data, error } = await supabase
      .from("user_feedback")
      .select("id, category, subject, message, status, page_path, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      return NextResponse.json(
        { error: "تعذر تحميل رسائلك السابقة." },
        { status: 500 }
      );
    }

    return NextResponse.json({ items: (data as UserFeedbackItem[]) ?? [] });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      category?: string;
      subject?: string;
      message?: string;
      pagePath?: string | null;
    } | null;

    const category = (body?.category ?? "").trim() as FeedbackCategory;
    const subject = (body?.subject ?? "").trim();
    const message = (body?.message ?? "").trim();
    const pagePath =
      typeof body?.pagePath === "string" && body.pagePath.trim().length > 0
        ? body.pagePath.trim().slice(0, 200)
        : null;

    if (!VALID_CATEGORIES.has(category)) {
      return NextResponse.json(
        { error: "يرجى اختيار نوع الرسالة بشكل صحيح." },
        { status: 400 }
      );
    }
    if (subject.length < 4 || subject.length > 120) {
      return NextResponse.json(
        { error: "يجب أن يكون العنوان بين ٤ و١٢٠ حرفاً." },
        { status: 400 }
      );
    }
    if (message.length < 10 || message.length > 1500) {
      return NextResponse.json(
        { error: "يجب أن تكون التفاصيل بين ١٠ و١٥٠٠ حرف." },
        { status: 400 }
      );
    }

    if (IS_LOCAL_MODE) {
      const localUser = await getLocalSessionUser();
      if (!localUser) {
        return NextResponse.json(
          { error: "يرجى تسجيل الدخول أولاً." },
          { status: 401 }
        );
      }
      try {
        const item = localSubmitFeedback(
          localUser.id,
          category,
          subject,
          message,
          pagePath
        );
        return NextResponse.json({ item }, { status: 201 });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "تعذر إرسال الرسالة.";
        const status = msg.includes("الحد الأقصى") ? 429 : 400;
        return NextResponse.json({ error: msg }, { status });
      }
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول أولاً." },
        { status: 401 }
      );
    }

    const { data, error } = await supabase.rpc("submit_user_feedback", {
      p_category: category,
      p_subject: subject,
      p_message: message,
      p_page_path: pagePath,
    });

    if (error) {
      const status = error.message.includes("FEEDBACK_RATE_LIMITED") ? 429 : 400;
      return NextResponse.json(
        { error: translateFeedbackError(error.message) },
        { status }
      );
    }

    const row = Array.isArray(data) ? data[0] : data;
    const item = row as UserFeedbackItem;

    const userName =
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split("@")[0] ||
      "مستخدم";

    // Best-effort instant delivery to owner (Telegram / Resend if configured)
    await notifyOwnerBestEffort({
      category,
      subject,
      message,
      userName,
      userEmail: user.email ?? "غير متاح",
      pagePath,
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء إرسال الرسالة." },
      { status: 500 }
    );
  }
}
