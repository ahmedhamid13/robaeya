import type { Metadata } from "next";
import {
  CheckCircle2,
  HeartHandshake,
  HeartPulse,
  Moon,
  Users,
} from "lucide-react";
import { CopyDuaButton } from "@/components/sunnah/CopyDuaButton";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "سنن وآداب الأعمال الأربعة",
  description:
    "ملخص عملي لسنن وآداب الأعمال الأربعة: صيام التطوع ودعاء الإفطار، صفة صلاة الجنازة واتباعها، آداب إطعام المسكين، وسنن وأدعية عيادة المريض.",
  keywords: [
    "سنن صيام التطوع",
    "دعاء الإفطار",
    "كيفية صلاة الجنازة",
    "سنن اتباع الجنازة",
    "دعاء الميت في صلاة الجنازة",
    "آداب إطعام المسكين",
    "سنن وآداب عيادة المريض",
    "دعاء عيادة المريض",
    "رباعية",
  ],
  alternates: { canonical: "/sunnah" },
  openGraph: {
    title: "سنن وآداب الأعمال الأربعة | رُبَاعِيَّة",
    description:
      "ملخص عملي لسنن وأدعية الصيام، صلاة الجنازة واتباعها، إطعام المسكين، وعيادة المريض.",
    url: "/sunnah",
  },
};

const QUICK_NAV = [
  { id: "fasting", label: "صيام التطوّع", emoji: "🌙" },
  { id: "funeral", label: "اتّباع الجنازة", emoji: "🕌" },
  { id: "feeding", label: "إطعام المسكين", emoji: "🍲" },
  { id: "visiting", label: "عيادة المريض", emoji: "💐" },
] as const;

const DUA_IFTAR =
  "ذَهَبَ الظَّمَأُ وَابْتَلَّتِ العُرُوقُ، وَثَبَتَ الأَجْرُ إِنْ شَاءَ اللَّهُ";

const DUA_JANAZAH =
  "اللَّهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ، وَعَافِهِ وَاعْفُ عَنْهُ، وَأَكْرِمْ نُزُلَهُ، وَوَسِّعْ مُدْخَلَهُ، وَاغْسِلْهُ بِالمَاءِ وَالثَّلْجِ وَالبَرَدِ، وَنَقِّهِ مِنَ الخَطَايَا كَمَا نَقَّيْتَ الثَّوْبَ الأَبْيَضَ مِنَ الدَّنَسِ";

const DUA_AFTER_BURIAL = "اللَّهُمَّ اغْفِرْ لَهُ، اللَّهُمَّ ثَبِّتْهُ";

const DUA_SICK_BUKHARI = "لا بَأسَ، طَهُورٌ إِنْ شَاءَ اللَّهُ";

const DUA_SICK_SEVEN =
  "أَسْأَلُ اللَّهَ العَظِيمَ رَبَّ العَرْشِ العَظِيمِ أَنْ يَشْفِيَكَ";

function DuaBox({
  title,
  dua,
  source,
}: {
  title: string;
  dua: string;
  source: string;
}) {
  return (
    <div className="rounded-2xl border border-amber-200/90 bg-amber-50/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-extrabold text-amber-900">{title}</p>
        <CopyDuaButton text={dua} />
      </div>
      <p className="mt-2 text-sm font-bold leading-8 text-emerald-950 sm:text-base">
        «{dua}»
      </p>
      <p className="mt-1 text-[11px] font-semibold text-stone-600">{source}</p>
    </div>
  );
}

export default function SunnahGuidePage() {
  const siteUrl = getSiteUrl();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    inLanguage: "ar",
    headline: "سنن وآداب الأعمال الأربعة",
    description:
      "ملخص عملي لسنن وأدعية صيام التطوع، صلاة الجنازة واتباعها، إطعام المسكين، وعيادة المريض.",
    mainEntityOfPage: `${siteUrl}/sunnah`,
    publisher: {
      "@type": "Organization",
      name: "رُبَاعِيَّة",
      url: siteUrl,
    },
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 md:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />

      {/* Hero + Hadith Banner */}
      <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8">
        <h1 className="text-2xl font-extrabold text-emerald-950 sm:text-3xl">
          سنن وآداب الأعمال الأربعة
        </h1>
        <p className="mt-2 text-sm leading-7 text-stone-600">
          ملخص سريع لأبرز السنن والآداب والأدعية المأثورة لكل عمل من أعمال
          الرباعية.
        </p>

        {/* Core Hadith */}
        <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 sm:p-5">
          <p className="text-xs font-bold text-emerald-800">
            قال رسول الله ﷺ:
          </p>
          <blockquote className="mt-1.5 text-sm font-bold leading-8 text-emerald-950 sm:text-base">
            «مَن أَصبَحَ مِنكُمُ اليَومَ صائِمًا؟ قالَ أبو بَكرٍ: أنا. قالَ:
            فمَن تَبِعَ مِنكُمُ اليَومَ جَنازَةً؟ قالَ أبو بَكرٍ: أنا. قالَ:
            فمَن أَطعَمَ مِنكُمُ اليَومَ مِسكينًا؟ قالَ أبو بَكرٍ: أنا. قالَ:
            فمَن عادَ مِنكُمُ اليَومَ مَريضًا؟ قالَ أبو بَكرٍ: أنا. فقالَ رسولُ
            اللهِ ﷺ:{" "}
            <span className="text-emerald-800">
              ما اجتَمَعنَ في امرِئٍ إلَّا دَخَلَ الجَنَّةَ
            </span>
            .»
          </blockquote>
          <p className="mt-1 text-xs font-semibold text-stone-500">
            رواه مسلم
          </p>
        </div>

        {/* Quick Jump Nav */}
        <nav
          aria-label="التنقل السريع بين الأعمال الأربعة"
          className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {QUICK_NAV.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2 text-xs font-extrabold text-emerald-950 transition hover:border-emerald-300 hover:bg-emerald-50/70"
            >
              <span aria-hidden="true">{item.emoji}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
      </section>

      {/* 1. Voluntary Fasting */}
      <section
        id="fasting"
        className="scroll-mt-20 space-y-4 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <Moon aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-extrabold text-emerald-950 sm:text-xl">
            ١. صيام التطوّع
          </h2>
        </div>

        <ul className="space-y-2 text-sm leading-7 text-stone-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">السحور وتأخيره:</strong> ولو
              بجرعة ماء قبيل الفجر، فالبركة في السحور (متفق عليه).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">النيّة:</strong> الأفضل
              تبييتها من الليل لأجر اليوم كاملاً، وتصح في التطوّع قبل الظهر لمن
              لم يأكل أو يشرب منذ الفجر (رواه مسلم).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">حفظ اللسان وتعجيل الفطر:</strong>{" "}
              البعد عن اللغو والجدال، والمبادرة بالإفطار فور غروب الشمس على رطب
              أو تمر أو ماء.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">أيام مستحبة:</strong> الاثنين
              والخميس، الأيام البيض (١٣، ١٤، ١٥ هجرياً)، وستة من شوال — مع
              اجتناب يومي العيد وأيام التشريق.
            </span>
          </li>
        </ul>

        <DuaBox
          title="دعاء الإفطار"
          dua={DUA_IFTAR}
          source="رواه أبو داود"
        />
      </section>

      {/* 2. Funeral Prayer & Following */}
      <section
        id="funeral"
        className="scroll-mt-20 space-y-4 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <Users aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-extrabold text-emerald-950 sm:text-xl">
            ٢. اتّباع الجنازة والصلاة عليها
          </h2>
        </div>

        {/* 4 Takbeers Summary */}
        <div className="rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4">
          <h3 className="text-xs font-extrabold text-emerald-950 sm:text-sm">
            صفة صلاة الجنازة (٤ تكبيرات بدون ركوع ولا سجود)
          </h3>
          <ol className="mt-2.5 grid grid-cols-1 gap-2 text-xs leading-6 text-stone-700 sm:grid-cols-2">
            <li className="rounded-xl border border-stone-200/70 bg-white p-2.5">
              <strong className="text-emerald-900">١. الأولى:</strong> قراءة
              الفاتحة (ويُستحب سورة قصيرة).
            </li>
            <li className="rounded-xl border border-stone-200/70 bg-white p-2.5">
              <strong className="text-emerald-900">٢. الثانية:</strong> الصلاة
              الإبراهيمية على النبي ﷺ.
            </li>
            <li className="rounded-xl border border-stone-200/70 bg-white p-2.5">
              <strong className="text-emerald-900">٣. الثالثة:</strong> الدعاء
              للميت بالرحمة والمغفرة.
            </li>
            <li className="rounded-xl border border-stone-200/70 bg-white p-2.5">
              <strong className="text-emerald-900">٤. الرابعة:</strong> وقفة
              يسيرة (أو دعاء عام قصير) ثم التسليم.
            </li>
          </ol>
        </div>

        <ul className="space-y-2 text-sm leading-7 text-stone-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">السكينة وتكثير الصفوف:</strong>{" "}
              الهدوء والتفكّر أثناء التشييع، ويُستحب أن يكون المصلون ثلاثة صفوف
              فأكثر.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">عند الدفن:</strong> عدم الجلوس
              حتى تُوضع الجنازة، والمشاركة في حثو ثلاث حثيات تراب عند الرأس
              (بدون تخصيص ذكر معيّن).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">
                الدعاء بعد الدفن فرادى:
              </strong>{" "}
              الوقوف عند القبر للاستغفار للميت وسؤال التثبيت له، ويدعو كل شخص
              بنفسه (رواه أبو داود).
            </span>
          </li>
        </ul>

        <div className="space-y-3">
          <DuaBox
            title="دعاء الميت في صلاة الجنازة"
            dua={DUA_JANAZAH}
            source="رواه مسلم"
          />
          <DuaBox
            title="الدعاء عند القبر بعد الدفن (فرادى)"
            dua={DUA_AFTER_BURIAL}
            source="رواه أبو داود"
          />
        </div>
      </section>

      {/* 3. Feeding the Needy */}
      <section
        id="feeding"
        className="scroll-mt-20 space-y-4 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <HeartHandshake aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-extrabold text-emerald-950 sm:text-xl">
            ٣. إطعام المسكين والصدقة
          </h2>
        </div>

        <ul className="space-y-2 text-sm leading-7 text-stone-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">الإخلاص وصدقة السر:</strong>{" "}
              إخفاؤها أبعد عن الرياء وأعظم أجراً (متفق عليه).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">تقديم الطيّب:</strong> اختيار
              طعام نظيف وجيد مما تحب، والبدء بالأقربين المحتاجين ثم الجيران
              والمتعففين.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">حفظ الكرامة والتيسير:</strong>{" "}
              التقديم بلطف وابتسامة دون منّ أو تصوير، ولو بوجبة بسيطة أو تمر
              وماء بنية صادقة.
            </span>
          </li>
        </ul>
      </section>

      {/* 4. Visiting the Sick */}
      <section
        id="visiting"
        className="scroll-mt-20 space-y-4 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <HeartPulse aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-extrabold text-emerald-950 sm:text-xl">
            ٤. عيادة المريض
          </h2>
        </div>

        <ul className="space-y-2 text-sm leading-7 text-stone-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">
                الوقت المناسب وتخفيف الزيارة:
              </strong>{" "}
              مراعاة راحة المريض وأهله وعدم الإطالة إلا إذا أحب بقاءك.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">
                بثّ الأمل وتقليل الأسئلة:
              </strong>{" "}
              الكلمة الطيبة والتفاؤل بالعافية، وتجنّب إرهاق المريض بكثرة
              الأسئلة.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">التيسير:</strong> إن لم يتيسر
              مريض من المعارف، يمكن زيارة مرضى المستشفيات العامة في مواعيد
              الزيارة الرسمية.
            </span>
          </li>
        </ul>

        <div className="space-y-3">
          <DuaBox
            title="دعاء عيادة المريض"
            dua={DUA_SICK_BUKHARI}
            source="رواه البخاري"
          />
          <DuaBox
            title="دعاء الشفاء (يُقال سبع مرات)"
            dua={DUA_SICK_SEVEN}
            source="رواه أبو داود والترمذي"
          />
        </div>
      </section>
    </div>
  );
}
