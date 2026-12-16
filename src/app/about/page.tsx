import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Lock,
  MapPin,
  PlusCircle,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { RobaeyaLogo } from "@/components/brand/RobaeyaLogo";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "عن رُبَاعِيَّة",
  description:
    "تعرّف على تطبيق رُبَاعِيَّة: فكرته المستوحاة من حديث أبي بكر الصديق في صحيح مسلم، وكيف تكوّن أو تنضم لمجموعة صغيرة حتى ٥ أفراد لإتمام الصيام واتباع الجنازة وإطعام المسكين وعيادة المريض.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "عن تطبيق رُبَاعِيَّة",
    description:
      "فكرة تطبيق رُبَاعِيَّة وكيفية عمل المجموعات المفتوحة والمقفولة والبحث بأقرب مسجد.",
  },
};

const HIGHLIGHTS = [
  {
    icon: Users,
    title: "مجموعات صغيرة (حتى ٥ أفراد)",
    desc: "يحدد منشئ المجموعة العدد الأقصى بين ٢ و ٥ أفراد فقط لتسهيل التنسيق والالتزام دون تشتيت.",
  },
  {
    icon: MapPin,
    title: "اختيار المسجد من الخريطة",
    desc: "تبدأ المجموعة بصلاة الجنازة (الظهر أو العصر) من مسجد محدد بدقة على الخريطة في بلدك.",
  },
  {
    icon: Lock,
    title: "مجموعات أو رباعية فردية",
    desc: "يمكن إنشاء مجموعة مفتوحة للقريبين، أو مقفولة بكود دعوة خاص، أو رباعية فردية خاصة بك وحدك لا تظهر للآخرين.",
  },
  {
    icon: Sparkles,
    title: "تنظيم عادل للأيام",
    desc: "يُسمح بمجموعة واحدة نشطة في كل يوم، وبحد أقصى ٣ مجموعات نشطة في أيام مختلفة لكل مستخدم.",
  },
  {
    icon: Trash2,
    title: "محو تلقائي للبيانات القديمة",
    desc: "لا نحتفظ بسجلات طويلة للمجموعات المنتهية؛ تُحذف المجموعات الأقدم من ٣٠ يوماً تلقائياً كل شهر.",
  },
  {
    icon: Smartphone,
    title: "تطبيق ويب تقدمي (PWA)",
    desc: "يعمل بسلاسة ويمكن تثبيته كتطبيق على هواتف Android و iOS وأجهزة macOS و Windows مع دعم الوضع الداكن.",
  },
];

const HOWTO_STEPS = [
  {
    name: "اختيار يوم صيام مناسب وتبييت النية",
    text: "اختر يوماً قريباً (مثل الإثنين أو الخميس أو الأيام البيض ١٣ و١٤ و١٥ هجرياً) وبيّت نية الصيام من الليل.",
  },
  {
    name: "تحديد مسجد لصلاة الجنازة (الظهر أو العصر)",
    text: "انضم لمجموعة مفتوحة قريبة منك أو أنشئ مجموعة جديدة وحدد المسجد من الخريطة لتجتمعوا فيه لصلاة الجنازة.",
  },
  {
    name: "إطعام مسكين في نفس اليوم",
    text: "اتفق مع مجموعتك عبر الوصف والتعليقات على توزيع وجبات أو إطعام محتاج قبل أو بعد الصلاة في نفس اليوم.",
  },
  {
    name: "عيادة مريض والدعاء له",
    text: "اختم يومك بزيارة مريض قريب أو في مستشفى مجاور لإدخال السرور على قلبه والدعاء له بالشفاء.",
  },
];

const ABOUT_FAQS = [
  {
    q: "كيف أطبّق حديث من أصبح منكم اليوم صائماً في يوم واحد؟",
    a: "تبدأ بتبييت نية الصيام من الليل، ثم تختار مسجداً تُصلى فيه الجنازات غالباً بعد الظهر أو العصر، وتُطعم مسكيناً في نفس اليوم، وتزور مريضاً وتدعو له. تطبيق رُبَاعِيَّة يجمع هذه الخطوات في خطة منظمة مع مجموعة صغيرة (حتى ٥ أفراد) أو بشكل فردي.",
  },
  {
    q: "هل تطبيق رُبَاعِيَّة مجاني ومتاح في كل الدول العربية؟",
    a: "نعم، التطبيق مجاني بالكامل بدون إعلانات، ويدعم البحث عن المساجد والمجموعات في جميع الدول العربية على الموبايل (Android و iOS) والكمبيوتر.",
  },
  {
    q: "ما أفضل أيام الأسبوع لعمل الرباعية؟",
    a: "الإثنين والخميس والأيام البيض (١٣، ١٤، ١٥ من كل شهر هجري) هي الأنسب لأنها أيام صيام مستحبة، ويقترحها التطبيق تلقائياً عند إنشاء مجموعة جديدة.",
  },
];

export default function AboutPage() {
  const siteUrl = getSiteUrl();
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "HowTo",
        name: "كيف تطبّق حديث الرباعية (حديث أبي بكر الصديق) في يوم واحد",
        description:
          "خطوات عملية لإتمام الصيام واتباع الجنازة وإطعام المسكين وعيادة المريض في يوم واحد عبر تطبيق رُبَاعِيَّة.",
        totalTime: "P1D",
        step: HOWTO_STEPS.map((s, i) => ({
          "@type": "HowToStep",
          position: i + 1,
          name: s.name,
          text: s.text,
          url: `${siteUrl}/about#step-${i + 1}`,
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: ABOUT_FAQS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
    ],
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 md:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-stone-600 transition hover:text-emerald-800"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة للرئيسية</span>
      </Link>

      {/* Hero intro */}
      <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-10">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <RobaeyaLogo size="lg" showText={false} />
          <div>
            <h1 className="text-2xl font-extrabold text-emerald-950 sm:text-3xl">
              عن تطبيق <span className="font-serif text-emerald-900">رُبَاعِيَّة</span>
            </h1>
            <p className="mt-1.5 text-sm leading-7 text-stone-600">
              منصة عربية مجانية وبسيطة لمساعدة الأصدقاء والجيران على الاجتماع في يوم
              واحد لإحياء أربع خصال عظيمة وردت في صحيح مسلم.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-emerald-900/15 bg-[#faf8f5] p-5 sm:p-6">
          <p className="mb-2 text-xs font-bold text-amber-700">
            أصل الفكرة في الحديث الشريف:
          </p>
          <blockquote className="font-serif text-base leading-9 text-stone-800 sm:text-lg sm:leading-10">
            «مَن أصبَحَ مِنكُمُ اليومَ صائِمًا؟ قال أبو بَكرٍ: أنا، قال: فمَن
            تَبِعَ مِنكُمُ اليومَ جِنازةً؟ قال أبو بَكرٍ: أنا، قال: فمَن
            أطعَمَ مِنكُمُ اليومَ مِسكينًا؟ قال أبو بَكرٍ: أنا، قال: فمَن
            عادَ مِنكُمُ اليومَ مَريضًا؟ قال أبو بَكرٍ: أنا، فقال رَسولُ اللهِ
            صلَّى اللهُ عليه وسلَّم:{" "}
            <span className="font-bold text-emerald-900">
              ما اجتَمَعنَ في امرِئٍ إلَّا دَخَلَ الجَنَّةَ
            </span>
            .»
          </blockquote>
          <p className="mt-2 text-xs text-stone-500">رواه مسلم</p>
        </div>
      </section>

      {/* How it works grid */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-emerald-950">
          مميزات وطريقة عمل رُبَاعِيَّة
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs"
            >
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-extrabold text-emerald-950">
                {title}
              </h3>
              <p className="mt-1.5 text-xs leading-6 text-stone-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Practical Step-by-Step Guide (HowTo for Search & AI Overviews) */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-emerald-950">
          دليل تطبيق الرباعية في يوم واحد (٤ خطوات)
        </h2>
        <ol className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {HOWTO_STEPS.map((step, idx) => (
            <li
              key={step.name}
              id={`step-${idx + 1}`}
              className="flex items-start gap-3 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-xs font-extrabold text-white">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-emerald-950">
                  {step.name}
                </h3>
                <p className="mt-1 text-xs leading-6 text-stone-600">
                  {step.text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Practical FAQ */}
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold text-emerald-950">
          أسئلة شائعة حول رُبَاعِيَّة
        </h2>
        <div className="space-y-2.5">
          {ABOUT_FAQS.map((item) => (
            <div
              key={item.q}
              className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs"
            >
              <h3 className="text-sm font-extrabold text-emerald-950">
                {item.q}
              </h3>
              <p className="mt-1.5 text-xs leading-6 text-stone-600">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy & CTA */}
      <section className="flex flex-col gap-5 rounded-3xl border border-emerald-200/80 bg-emerald-50/70 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-emerald-900">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="text-base font-extrabold">
              الخصوصية والبساطة أولاً
            </h2>
          </div>
          <p className="max-w-lg text-xs leading-6 text-stone-600">
            لا تظهر أسماء الأعضاء للزوار غير المسجلين، وتعليقات التنسيق حصرية لأعضاء
            نفس المجموعة فقط. يمكنك الاطلاع على{" "}
            <Link
              href="/privacy"
              className="font-bold text-emerald-800 underline"
            >
              سياسة الخصوصية
            </Link>{" "}
            في أي وقت.
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
          <Link
            href="/groups"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-900"
          >
            <Compass className="h-4 w-4" />
            <span>المجموعات القريبة</span>
          </Link>
          <Link
            href="/groups/new"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-emerald-800/20 bg-white px-5 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50"
          >
            <PlusCircle className="h-4 w-4 text-amber-600" />
            <span>إنشاء مجموعة</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
