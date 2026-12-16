import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "سياسة الخصوصية وإخلاء المسؤولية",
  description:
    "سياسة الخصوصية وإخلاء المسؤولية لتطبيق رُبَاعِيَّة — كيف نحافظ على بياناتك وخصوصيتك، وإرشادات السلامة والمسؤولية الشخصية.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 md:py-12">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-stone-600 transition hover:text-emerald-800"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة للرئيسية</span>
      </Link>

      <div className="space-y-6 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-emerald-950 sm:text-2xl">
              سياسة الخصوصية وإخلاء المسؤولية — رُبَاعِيَّة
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
            البريد الإلكتروني (عبر التسجيل المباشر أو الدخول بحساب Google)، البلد
            لتحديد المساجد في بلدك، ورقم المحمول (اختياري تماماً). عند استخدام ميزة
            البحث عن أقرب المجموعات، نستخدم إحداثيات موقعك مؤقتاً للبحث فقط دون
            تخزين موقعك الشخصي في قاعدة البيانات.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-7 text-stone-700">
          <h2 className="text-base font-extrabold text-emerald-950">
            ٢. حماية خصوصية الأعضاء والمجموعات
          </h2>
          <p>
            لا تظهر أسماء أعضاء المجموعات للزوار غير المسجلين، ولا يظهر رقم
            المحمول الاختياري إلا لأعضاء نفس المجموعة فقط. كما أن المجموعات
            المقفولة والرباعيات الفردية وتعليقات التنسيق محمية بسياسات أمان قاعدة
            البيانات (Row Level Security) ولا يطلع عليها إلا أصحابها.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-7 text-stone-700">
          <h2 className="text-base font-extrabold text-emerald-950">
            ٣. المحو التلقائي للبيانات القديمة
          </h2>
          <p>
            لا نحتفظ بسجل طويل للمجموعات المنتهية؛ يتم حذف المجموعات التي مرّ على
            تاريخها أكثر من ٣٠ يوماً (مع أعضائها وتعليقاتها وإشعاراتها) تلقائياً
            بشكل شهري، مع الإبقاء فقط على رصيد الموثوقية والتقييم العام للحساب.
            كما نجمع إحصائيات استخدام وأداء عامة غير شخصية (مثل عدد الزيارات
            ونوع الجهاز) لتحسين التطبيق فقط دون أي إعلانات أو تتبع لطرف ثالث،
            وتُحذف سجلاتها تلقائياً بعد ٩٠ يوماً.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-7 text-stone-700">
          <h2 className="text-base font-extrabold text-emerald-950">
            ٤. عدم مشاركة البيانات
          </h2>
          <p>
            لا نبيع ولا نشارك بياناتك مع أي جهات إعلانية أو أطراف ثالثة. تُستخدم
            بياناتك حصراً لتنسيق أعمال الرباعية داخل التطبيق.
          </p>
        </section>

        {/* Prominent Disclaimer & Personal Safety Section */}
        <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-5 text-sm leading-7 text-stone-700">
          <div className="flex items-center gap-2 text-amber-950">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            <h2 className="text-base font-extrabold">
              ٥. إخلاء المسؤولية والسلامة الشخصية
            </h2>
          </div>
          <p>
            تطبيق <strong>«رُبَاعِيَّة»</strong> هو أداة تقنية تطوعية للتنسيق
            فقط، ويُخلي التطبيق والقائمون عليه مسؤوليتهم القانونية والأخلاقية
            بالكامل عن أي سوء استخدام من قِبل أي مستخدم، أو عن أي سلوك أو تعامل
            أو لقاء يتم بين الأعضاء خارج التطبيق.
          </p>
          <p>
            يتحمل كل فرد <strong>المسؤولية الكاملة عن نفسه وقراراته وسلامته الشخصية</strong>،
            ويُرجى من جميع المستخدمين أخذ الحيطة والحذر اللازمين دائماً، ومن ذلك:
          </p>
          <ul className="list-disc space-y-1 pr-5 text-xs leading-6 text-stone-700">
            <li>الالتقاء في الأماكن العامة والمساجد المعلنة وفي الأوقات المحددة فقط.</li>
            <li>مراجعة رصيد الموثوقية والتقييم العام للأعضاء واستخدام خيار «بموافقة المنشئ» أو المجموعات المقفولة عند الرغبة.</li>
            <li>عدم مشاركة أي بيانات مالية أو معلومات شخصية حساسة مع أشخاص لا تعرفهم مسبقاً.</li>
          </ul>
          <p className="text-xs font-bold text-amber-900">
            باستخدامك لتطبيق رُبَاعِيَّة، فإنك تقرّ وتوافق على أن استخدامك للمنصة
            ومشاركتك في أي مجموعة تقع على مسؤوليتك الشخصية الكاملة.
          </p>
        </section>
      </div>
    </div>
  );
}
