import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  Compass,
  MapPin,
  MoonStar,
  PlusCircle,
  Sparkles,
  Stethoscope,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { RobaeyaLogo } from "@/components/brand/RobaeyaLogo";
import { getHomepageCommunityData } from "@/lib/community-stats";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getUpcomingFastingDays } from "@/lib/fasting-days";
import { formatArabicShortDate, formatPrayerTime } from "@/lib/format";
import { getLocalSessionUser } from "@/lib/local-session";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

function formatOpenGroupsCount(count: number): string {
  if (count === 1) return "مجموعة مفتوحة الآن";
  if (count === 2) return "مجموعتان مفتوحتان الآن";
  if (count >= 3 && count <= 10) return `${count} مجموعات مفتوحة الآن`;
  return `${count} مجموعة مفتوحة الآن`;
}

function formatCompletedGroupsCount(count: number): string {
  if (count === 1) return "رباعية مكتملة";
  if (count === 2) return "رباعيتان مكتملتان";
  if (count >= 3 && count <= 10) return `${count} رباعيات مكتملة`;
  return `${count} رباعية مكتملة`;
}

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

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
  const communityPromise = getHomepageCommunityData();

  if (IS_LOCAL_MODE) {
    isLoggedIn = Boolean(await getLocalSessionUser());
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isLoggedIn = Boolean(user);
  }

  const { activeOpenGroupsCount, completedGroupsCount, upcomingGroups } =
    await communityPromise;
  const fastingDays = getUpcomingFastingDays(4);
  const showImpactBar = activeOpenGroupsCount > 0 || completedGroupsCount > 0;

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
      <section className="mx-auto max-w-5xl px-4 pt-12 pb-16 sm:px-6 md:pt-20 md:pb-20">
        <div className="flex flex-col items-center text-center">
          <RobaeyaLogo size="lg" showText={false} />

          <h1 className="mt-6 text-4xl font-extrabold leading-relaxed tracking-tight text-emerald-950 sm:text-5xl">
            <span className="font-serif text-emerald-900">رُبَاعِيَّة</span>
          </h1>
          <p className="mt-3 max-w-md text-sm leading-7 text-stone-500 sm:text-base">
            مجموعات صغيرة تجتمع لإحياء أربع خصال في يوم واحد
          </p>

          {/* Hadith Card */}
          <div className="relative mt-10 w-full max-w-3xl overflow-hidden rounded-3xl border border-emerald-900/15 bg-white/95 px-6 py-8 shadow-sm sm:px-10 sm:py-10">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-l from-emerald-800 via-amber-500 to-emerald-800" />
            <p className="mb-4 text-xs font-bold tracking-wide text-amber-700">
              قال رسول الله ﷺ:
            </p>
            <blockquote className="font-serif text-lg leading-10 text-stone-800 sm:text-xl sm:leading-[2.6rem]">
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
            <p className="mt-5 text-xs font-medium text-stone-400">
              رواه مسلم
            </p>
          </div>

          {/* Primary CTAs */}
          <div className="mt-10 flex w-full max-w-md flex-col gap-3.5 sm:max-w-none sm:flex-row sm:justify-center">
            <Link
              href="/groups"
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-7 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900"
            >
              <Compass className="h-5 w-5" />
              <span>ابحث عن أقرب مجموعة</span>
            </Link>
            <Link
              href={isLoggedIn ? "/groups/new" : "/login?next=/groups/new"}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-emerald-800/20 bg-white px-7 py-3.5 text-sm font-bold text-emerald-900 shadow-xs transition hover:bg-emerald-50"
            >
              <PlusCircle className="h-5 w-5 text-amber-600" />
              <span>{isLoggedIn ? "إنشاء مجموعة جديدة" : "سجّل الدخول وابدأ"}</span>
            </Link>
          </div>

          {/* Subtle Community Impact Pill Row */}
          {showImpactBar && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {activeOpenGroupsCount > 0 && (
                <Link
                  href="/groups"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 sm:text-sm"
                >
                  <span
                    className="h-2 w-2 rounded-full bg-emerald-600"
                    aria-hidden="true"
                  />
                  <span>{formatOpenGroupsCount(activeOpenGroupsCount)}</span>
                </Link>
              )}
              {completedGroupsCount > 0 && (
                <div className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-amber-200/80 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 sm:text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>{formatCompletedGroupsCount(completedGroupsCount)}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Upcoming Recommended Fasting Days Strip */}
      {fastingDays.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6 md:py-8">
          <div className="mb-5 flex flex-col gap-1 text-center sm:text-right">
            <h2 className="inline-flex items-center justify-center gap-2 text-lg font-extrabold text-emerald-950 sm:justify-start sm:text-xl">
              <Sparkles className="h-5 w-5 shrink-0 text-amber-700" />
              <span>أقرب أيام الصيام المستحبة</span>
            </h2>
            <p className="text-xs leading-6 text-stone-500 sm:text-sm">
              اختر يوماً مباركاً من الإثنين والخميس والأيام البيض وابدأ التخطيط لرباعيتك بضغطة واحدة
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {fastingDays.map((day) => {
              const targetPath = `/groups/new?date=${day.isoDate}`;
              const href = isLoggedIn
                ? targetPath
                : `/login?next=${encodeURIComponent(targetPath)}`;
              const isWhiteDay =
                day.kind === "white-day" || day.kind === "both";

              return (
                <Link
                  key={day.isoDate}
                  href={href}
                  className={`group flex min-h-[64px] items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-3.5 shadow-xs transition hover:bg-emerald-50/60 ${
                    isWhiteDay
                      ? "border-amber-200/80 hover:border-amber-300"
                      : "border-stone-200/80 hover:border-emerald-200"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isWhiteDay
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      <CalendarDays className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 text-right">
                      <p className="text-sm font-bold leading-snug text-emerald-950">
                        {day.label}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {day.sublabel}
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="h-4 w-4 shrink-0 text-stone-400 transition group-hover:text-emerald-800" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Upcoming Open Public Groups Preview */}
      {upcomingGroups.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 md:py-10">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="text-center sm:text-right">
              <h2 className="text-xl font-extrabold text-emerald-950 sm:text-2xl">
                مجموعات مفتوحة قادمة الآن
              </h2>
              <p className="mt-1 text-xs leading-6 text-stone-500 sm:text-sm">
                انضم إلى أقرب مجموعة عامة متاحة وشارك في إتمام الخصال الأربع
              </p>
            </div>
            <Link
              href="/groups"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 self-center rounded-xl border border-emerald-200/80 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 sm:self-auto sm:text-sm"
            >
              <span>عرض كل المجموعات القريبة</span>
              <ChevronLeft className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {upcomingGroups.map((group) => (
              <Link
                key={group.id}
                href={`/groups/${group.id}`}
                className="group flex min-h-[44px] flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs transition hover:border-emerald-200 hover:bg-stone-50"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${
                        group.prayer_time === "dhuhr"
                          ? "border-emerald-200/80 bg-emerald-50 text-emerald-800"
                          : "border-amber-200/80 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {formatPrayerTime(group.prayer_time)}
                    </span>
                    <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                      {formatArabicShortDate(group.event_date)}
                    </span>
                  </div>

                  <h3 className="mt-3.5 line-clamp-1 text-base font-extrabold text-emerald-950">
                    {group.mosque_name}
                  </h3>

                  {group.mosque_address && (
                    <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-5 text-stone-500">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                      <span className="line-clamp-2">{group.mosque_address}</span>
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-stone-600">
                    <Users className="h-3.5 w-3.5 text-emerald-700" />
                    <span>حتى {group.max_members} أفراد</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-800 group-hover:text-emerald-950">
                    <span>عرض المجموعة</span>
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* The 4 Deeds Grid */}
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 md:py-14">
        <div className="mb-8 text-center sm:text-right">
          <h2 className="text-xl font-extrabold text-emerald-950 sm:text-2xl">
            كيف تعمل مجموعة الرباعية؟
          </h2>
          <p className="mt-2 text-sm leading-7 text-stone-500">
            رباعية واحدة في كل يوم (فردية خاصة بك أو ضمن مجموعة حتى ٥ أفراد، وبحد أقصى ٣ رباعيات نشطة بأيام مختلفة)
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FOUR_DEEDS.map(({ title, desc, icon: Icon, accent }) => (
            <div
              key={title}
              className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-xs transition hover:border-emerald-200"
            >
              <div
                className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl ${accent}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-stone-900">{title}</h3>
              <p className="mt-2 text-xs leading-6 text-stone-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SEO & User-friendly FAQ Section */}
      <section className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 md:pt-10 md:pb-20">
        <h2 className="mb-6 text-lg font-extrabold text-emerald-950 sm:text-xl">
          أسئلة شائعة
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {FAQ_ITEMS.map((item) => (
            <div
              key={item.q}
              className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs"
            >
              <h3 className="text-sm font-extrabold text-emerald-950">
                {item.q}
              </h3>
              <p className="mt-2 text-xs leading-6 text-stone-600">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
