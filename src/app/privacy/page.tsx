import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "سياسة الخصوصية",
  description:
    "سياسة الخصوصية لتطبيق رباعية — كيف نحافظ على بياناتك وخصوصيتك ونمسح البيانات القديمة تلقائياً كل شهر.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 md:py-12">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-stone-600 transition hover:text-emerald-800"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة للرئيسية</span>
      </Link>

      <div className="space-y-6 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-emerald-950">
              سياسة الخصوصية — تطبيق رباعية
            </h1>
            <p className="text-xs text-stone-500">آخر تحديث: ديسمبر ٢٠٢٦</p>
          </div>
        </div>

        <section className="space-y-2 text-sm leading-7 text-stone-700">
          <h2 className="text-base font-extrabold text-emerald-950">
            ١. البيانات التي نجمعها
          </h2>
          <p>
            نجمع الحد الأدنى فقط من البيانات اللازمة لتشغيل التطبيق: الاسم الظاهر،
            البريد الإلكتروني (عبر التسجيل المباشر أو الدخول بحساب Google)، والبلد
            لتحديد المساجد في بلدك. عند استخدام ميزة البحث عن أقرب المجموعات، نستخدم
            إحداثيات موقعك مؤقتاً للبحث فقط دون تخزين موقعك الشخصي في قاعدة البيانات.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-7 text-stone-700">
          <h2 className="text-base font-extrabold text-emerald-950">
            ٢. حماية خصوصية الأعضاء والمجموعات
          </h2>
          <p>
            لا تظهر أسماء أعضاء المجموعات للزوار غير المسجلين. كما أن المجموعات
            المقفولة وتعليقات التنسيق داخل جميع المجموعات محمية بسياسات أمان قاعدة
            البيانات (Row Level Security) ولا يطلع عليها إلا أعضاء نفس المجموعة فقط.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-7 text-stone-700">
          <h2 className="text-base font-extrabold text-emerald-950">
            ٣. المحو التلقائي للبيانات القديمة
          </h2>
          <p>
            لا نحتفظ بسجل طويل للمجموعات المنتهية؛ يتم حذف المجموعات التي مرّ على
            تاريخها أكثر من ٣٠ يوماً (مع أعضائها وتعليقاتها وإشعاراتها) تلقائياً
            بشكل شهري.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-7 text-stone-700">
          <h2 className="text-base font-extrabold text-emerald-950">
            ٤. عدم مشاركة البيانات
          </h2>
          <p>
            لا نبيع ولا نشارك بياناتك مع أي جهات إعلانية أو أطراف ثالثة. تُستخدم
            بياناتك حصراً لتنسيق مجموعات الرباعية داخل التطبيق.
          </p>
        </section>
      </div>
    </div>
  );
}
