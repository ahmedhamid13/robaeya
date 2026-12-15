import Link from "next/link";
import {
  Compass,
  HeartHandshake,
  MoonStar,
  PlusCircle,
  Stethoscope,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { RobaeyaLogo } from "@/components/brand/RobaeyaLogo";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

const FAQ_ITEMS = [
  {
    q: "ما هو تطبيق رباعية؟",
    a: "تطبيق مجاني لتكوين مجموعات صغيرة (بحد أقصى ٥ أفراد) للتعاون على إتمام خصال حديث أبي بكر الأربعة في يوم واحد: الصيام، اتباع جنازة، إطعام مسكين، وعيادة مريض.",
  },
  {
    q: "كيف أنضم أو أنشئ مجموعة رباعية؟",
    a: "يمكنك تصفح المجموعات المفتوحة القريبة من موقعك والانضمام لأي مجموعة، أو إنشاء مجموعة جديدة بتحديد اليوم وميعاد صلاة الظهر أو العصر واختيار المسجد من الخريطة (مفتوحة للقريبين أو مقفولة بكود دعوة).",
  },
  {
    q: "كم مجموعة نشطة يمكنني المشاركة فيها؟",
    a: "يمكنك المشاركة في مجموعة واحدة نشطة في كل يوم، وبحد أقصى ٣ مجموعات نشطة في أيام مختلفة.",
  },
];

const FOUR_DEEDS = [
  {
    title: "١. الصيام",
    desc: "تبيت النية وتصبح صائماً في يوم الرباعية احتساباً للأجر.",
    icon: MoonStar,
    accent: "bg-emerald-100 text-emerald-800",
  },
  {
    title: "٢. اتباع جنازة",
    desc: "تجتمع المجموعة في المسجد المحدد على الخريطة لصلاة الظهر أو العصر.",
    icon: Users,
    accent: "bg-amber-100 text-amber-800",
  },
  {
    title: "٣. إطعام مسكين",
    desc: "تتفق المجموعة في الوصف والتعليقات على إطعام محتاج في نفس اليوم.",
    icon: UtensilsCrossed,
    accent: "bg-emerald-100 text-emerald-800",
  },
  {
    title: "٤. عيادة مريض",
    desc: "زيارة مريض قريب أو في مستشفى لإدخال السرور والدعاء له بالشفاء.",
    icon: Stethoscope,
    accent: "bg-amber-100 text-amber-800",
  },
];

export default async function HomePage() {
  let isLoggedIn = false;
  if (IS_LOCAL_MODE) {
    isLoggedIn = Boolean(await getLocalSessionUser());
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isLoggedIn = Boolean(user);
  }

  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: "رباعية",
        alternateName: "Robaeya",
        url: siteUrl,
        inLanguage: "ar",
        applicationCategory: "LifestyleApplication",
        operatingSystem: "Web, iOS, Android",
        offers: { "@type": "Offer", price: "0", priceCurrency: "EGP" },
        description:
          "تطبيق لتكوين مجموعات صغيرة حتى ٥ أفراد للتعاون على إتمام الصيام واتباع جنازة وإطعام مسكين وعيادة مريض في يوم واحد.",
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ_ITEMS.map((item) => ({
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
    <div className="bg-islamic-pattern">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Hero Section */}
      <section className="mx-auto max-w-5xl px-4 pt-8 pb-10 sm:px-6 md:pt-14 md:pb-14">
        <div className="flex flex-col items-center text-center">
          <RobaeyaLogo size="lg" showText={false} />

          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-900">
            <HeartHandshake className="h-3.5 w-3.5 text-amber-600" />
            <span>مجموعات صغيرة حتى ٥ أفراد للتعاون على الخير</span>
          </span>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-emerald-950 sm:text-4xl md:text-5xl">
            تطبيق <span className="font-serif text-emerald-800">رُبَاعِيَّة</span>
          </h1>

          {/* Hadith Card */}
          <div className="relative mt-6 w-full max-w-3xl overflow-hidden rounded-3xl border border-emerald-900/15 bg-white/95 p-6 shadow-sm sm:p-8">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-l from-emerald-800 via-amber-500 to-emerald-800" />
            <p className="mb-2 text-xs font-bold tracking-wide text-amber-700">
              قال رسول الله ﷺ:
            </p>
            <blockquote className="font-serif text-lg leading-9 text-stone-800 sm:text-xl sm:leading-10">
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
            <p className="mt-3 text-xs font-medium text-stone-400">
              رواه مسلم
            </p>
          </div>

          {/* Primary CTAs */}
          <div className="mt-7 flex w-full max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
            <Link
              href="/groups"
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900"
            >
              <Compass className="h-5 w-5" />
              <span>ابحث عن أقرب مجموعة</span>
            </Link>
            <Link
              href={isLoggedIn ? "/groups/new" : "/login?next=/groups/new"}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-emerald-800/20 bg-white px-6 py-3 text-sm font-bold text-emerald-900 shadow-xs transition hover:bg-emerald-50"
            >
              <PlusCircle className="h-5 w-5 text-amber-600" />
              <span>{isLoggedIn ? "إنشاء مجموعة رباعية" : "سجّل الدخول وابدأ"}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* The 4 Deeds Grid */}
      <section className="mx-auto max-w-5xl px-4 pb-12 sm:px-6">
        <div className="mb-5 text-center sm:text-right">
          <h2 className="text-xl font-extrabold text-emerald-950">
            كيف تعمل مجموعة الرباعية؟
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            مجموعة واحدة في كل يوم (حتى ٣ مجموعات نشطة بأيام مختلفة)، بحد أقصى ٥ أفراد، مفتوحة للقريبين أو مقفولة بكود دعوة
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {FOUR_DEEDS.map(({ title, desc, icon: Icon, accent }) => (
            <div
              key={title}
              className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs transition hover:border-emerald-200"
            >
              <div
                className={`mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl ${accent}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-stone-900">{title}</h3>
              <p className="mt-1.5 text-xs leading-6 text-stone-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SEO & User-friendly FAQ Section */}
      <section className="mx-auto max-w-5xl px-4 pb-12 sm:px-6">
        <h2 className="mb-4 text-lg font-extrabold text-emerald-950">
          أسئلة شائعة حول رباعية
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {FAQ_ITEMS.map((item) => (
            <div
              key={item.q}
              className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-xs"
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
    </div>
  );
}
