import { after, NextResponse } from "next/server";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localGetMyFeedback, localSubmitFeedback } from "@/lib/local-store";
import { getSiteUrl } from "@/lib/site-url";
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

function sanitizeSingleLine(value: string, maxLen: number): string {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizePagePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\r\n\t]/g, "").trim();
  if (!cleaned.startsWith("/") || cleaned.startsWith("//")) return null;
  // Strip query string and hash to prevent leaking tokens/invite codes
  const pathOnly = cleaned.split(/[?#]/)[0] ?? "";
  if (!pathOnly.startsWith("/")) return null;
  return pathOnly.slice(0, 200);
}

function mapFeedbackRpcError(raw: string): { message: string; status: number } {
  if (raw.includes("AUTH_REQUIRED")) {
    return { message: "يرجى تسجيل الدخول أولاً.", status: 401 };
  }
  if (raw.includes("FEEDBACK_RATE_LIMITED")) {
    return {
      message: "وصلت للحد الأقصى للرسائل اليوم (٥ رسائل خلال ٢٤ ساعة).",
      status: 429,
    };
  }
  if (raw.includes("INVALID_CATEGORY")) {
    return { message: "نوع الرسالة غير صالح.", status: 400 };
  }
  if (raw.includes("INVALID_SUBJECT_LENGTH")) {
    return { message: "يجب أن يكون العنوان بين ٤ و١٢٠ حرفاً.", status: 400 };
  }
  if (raw.includes("INVALID_MESSAGE_LENGTH")) {
    return { message: "يجب أن تكون التفاصيل بين ١٠ و١٥٠٠ حرف.", status: 400 };
  }
  return {
    message: "تعذر إرسال الرسالة حالياً. يرجى المحاولة مرة أخرى.",
    status: 500,
  };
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
  const safeUserName = sanitizeSingleLine(params.userName, 80) || "مستخدم";
  const safeEmail = sanitizeSingleLine(params.userEmail, 120) || "غير متاح";
  const safeSubject = sanitizeSingleLine(params.subject, 120);

  // 1. Optional Telegram Bot instant alert (100% free & unlimited)
  const tgToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const tgChatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (tgToken && tgChatId) {
    const rawText = [
      `📩 رسالة جديدة في رُبَاعِيَّة`,
      `النوع: ${categoryLabel}`,
      `المستخدم: ${safeUserName} (${safeEmail})`,
      params.pagePath ? `الصفحة: ${params.pagePath}` : null,
      `العنوان: ${safeSubject}`,
      ``,
      params.message,
    ]
      .filter((line) => line !== null)
      .join("\n");

    const text = rawText.length > 4000 ? `${rawText.slice(0, 3997)}...` : rawText;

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
        <p><strong>المستخدم:</strong> ${escapeHtml(safeUserName)} (${escapeHtml(safeEmail)})</p>
        ${params.pagePath ? `<p><strong>الصفحة:</strong> <code>${escapeHtml(params.pagePath)}</code></p>` : ""}
        <p><strong>العنوان:</strong> ${escapeHtml(safeSubject)}</p>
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
          subject: `[رُبَاعِيَّة] ${categoryLabel}: ${safeSubject}`,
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
    // CSRF defense-in-depth: enforce same-origin (proxy-aware on Vercel) & JSON Content-Type
    const origin = request.headers.get("origin");
    if (origin) {
      const siteUrl = getSiteUrl();
      const allowedOrigins = new Set<string>([
        new URL(request.url).origin,
        siteUrl,
      ]);
      const forwardedHost = request.headers.get("x-forwarded-host");
      if (forwardedHost && forwardedHost === new URL(siteUrl).host) {
        const forwardedProto =
          request.headers.get("x-forwarded-proto") ?? "https";
        allowedOrigins.add(`${forwardedProto}://${forwardedHost}`);
      }
      if (!allowedOrigins.has(origin)) {
        return NextResponse.json({ error: "طلب غير مصرح به." }, { status: 403 });
      }
    }
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return NextResponse.json(
        { error: "نوع المحتوى غير مدعوم." },
        { status: 415 }
      );
    }

    // Authenticate BEFORE parsing body
    let localUserId: string | null = null;
    let supabaseClient: Awaited<ReturnType<typeof createClient>> | null = null;
    let supabaseUser: {
      email?: string | null;
      user_metadata?: Record<string, unknown>;
    } | null = null;

    if (IS_LOCAL_MODE) {
      const localUser = await getLocalSessionUser();
      if (!localUser) {
        return NextResponse.json(
          { error: "يرجى تسجيل الدخول أولاً." },
          { status: 401 }
        );
      }
      localUserId = localUser.id;
    } else {
      supabaseClient = await createClient();
      const {
        data: { user },
      } = await supabaseClient.auth.getUser();
      if (!user) {
        return NextResponse.json(
          { error: "يرجى تسجيل الدخول أولاً." },
          { status: 401 }
        );
      }
      supabaseUser = user;
    }

    const body = (await request.json().catch(() => null)) as {
      category?: string;
      subject?: string;
      message?: string;
      pagePath?: unknown;
    } | null;

    const category = (body?.category ?? "").trim() as FeedbackCategory;
    const subject = sanitizeSingleLine(body?.subject ?? "", 120);
    const message = (body?.message ?? "").trim();
    const pagePath = sanitizePagePath(body?.pagePath);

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

    if (IS_LOCAL_MODE && localUserId) {
      try {
        const item = localSubmitFeedback(
          localUserId,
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

    if (!supabaseClient || !supabaseUser) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول أولاً." },
        { status: 401 }
      );
    }

    const { data, error } = await supabaseClient.rpc("submit_user_feedback", {
      p_category: category,
      p_subject: subject,
      p_message: message,
      p_page_path: pagePath,
    });

    if (error) {
      const mapped = mapFeedbackRpcError(error.message);
      return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") {
      return NextResponse.json(
        { error: "تعذر تأكيد حفظ الرسالة. يرجى المحاولة مرة أخرى." },
        { status: 500 }
      );
    }
    const item = row as UserFeedbackItem;

    const userName =
      (typeof supabaseUser.user_metadata?.full_name === "string"
        ? supabaseUser.user_metadata.full_name
        : "") ||
      supabaseUser.email?.split("@")[0] ||
      "مستخدم";
    const userEmail = supabaseUser.email ?? "غير متاح";

    // Run owner notification after sending 201 response (zero latency added for user)
    after(() =>
      notifyOwnerBestEffort({
        category,
        subject,
        message,
        userName,
        userEmail,
        pagePath,
      })
    );

    return NextResponse.json({ item }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء إرسال الرسالة." },
      { status: 500 }
    );
  }
}
