import type { Metadata } from "next";
import {
  BookOpen,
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
    "دليل مختصر وموثّق لسنن وآداب الأعمال الأربعة الواردة في حديث صحيح مسلم: صيام التطوع ودعاء الإفطار، كيفية صلاة الجنازة واتباعها، آداب إطعام المسكين، وسنن وأدعية عيادة المريض.",
  keywords: [
    "سنن صيام التطوع",
    "دعاء الإفطار الصحيح",
    "كيفية صلاة الجنازة",
    "سنن اتباع الجنازة والدفن",
    "دعاء الميت في صلاة الجنازة",
    "آداب إطعام المسكين والصدقة",
    "سنن وآداب عيادة المريض",
    "دعاء عيادة المريض",
    "حديث من أصبح منكم اليوم صائما",
    "رباعية",
  ],
  alternates: { canonical: "/sunnah" },
  openGraph: {
    title: "سنن وآداب الأعمال الأربعة | رُبَاعِيَّة",
    description:
      "دليل عملي موثّق لسنن وأدعية الصيام، صلاة الجنازة واتباعها، إطعام المسكين، وعيادة المريض.",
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
  note,
}: {
  title: string;
  dua: string;
  source: string;
  note?: string;
}) {
  return (
    <div className="rounded-2xl border border-amber-200/90 bg-amber-50/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-extrabold text-amber-900">{title}</p>
        <CopyDuaButton text={dua} />
      </div>
      <p className="mt-2.5 text-sm font-bold leading-8 text-emerald-950 sm:text-base">
        «{dua}»
      </p>
      <p className="mt-1.5 text-[11px] font-semibold text-stone-600">
        {source}
        {note ? ` — ${note}` : ""}
      </p>
    </div>
  );
}

export default function SunnahGuidePage() {
  const siteUrl = getSiteUrl();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    inLanguage: "ar",
    headline: "سنن وآداب الأعمال الأربعة في يوم واحد",
    description:
      "دليل عملي موثّق لسنن وأدعية صيام التطوع، صلاة الجنازة واتباعها، إطعام المسكين، وعيادة المريض.",
    mainEntityOfPage: `${siteUrl}/sunnah`,
    publisher: {
      "@type": "Organization",
      name: "رُبَاعِيَّة",
      url: siteUrl,
    },
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 md:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />

      {/* Hero + Hadith Banner */}
      <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">
          <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
          <span>دليل عملي موثّق</span>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold text-emerald-950 sm:text-3xl">
          سنن وآداب الأعمال الأربعة
        </h1>
        <p className="mt-2 text-sm leading-7 text-stone-600">
          خلاصة عملية وموثّقة من السنة النبوية الصحيحة لآداب وأدعية كل عمل من
          أعمال الرباعية الأربعة، لتيسير تطبيقها على هدي النبي ﷺ.
        </p>

        {/* Core Hadith */}
        <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 sm:p-5">
          <p className="text-xs font-bold text-emerald-800">
            عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ:
          </p>
          <blockquote className="mt-2 text-sm font-bold leading-8 text-emerald-950 sm:text-base">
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
          <p className="mt-1.5 text-xs font-semibold text-stone-500">
            رواه مسلم في صحيحه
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
        className="scroll-mt-20 space-y-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-7"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <Moon aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-emerald-700">العمل الأول</p>
            <h2 className="text-xl font-extrabold text-emerald-950">
              صيام التطوّع
            </h2>
          </div>
        </div>

        <p className="rounded-2xl bg-stone-50/90 p-3.5 text-xs leading-6 text-stone-700">
          <strong className="text-emerald-950">الفضل:</strong> قال ﷺ: «مَن صامَ
          يَومًا في سَبيلِ اللهِ بَعَّدَ اللهُ وَجهَهُ عَنِ النَّارِ سَبعينَ
          خَريفًا»{" "}
          <span className="text-stone-500">(متفق عليه)</span>.
        </p>

        <ul className="space-y-2.5 text-sm leading-7 text-stone-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">السحور وتأخيره:</strong> يُسن
              السحور ولو بجرعة ماء، وتأخيره قبيل الفجر؛ لقوله ﷺ: «تَسَحَّروا فإنَّ
              في السَّحورِ بَرَكةً» (متفق عليه).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">النيّة:</strong> الأفضل تبييت
              النيّة من الليل ليُكتب أجر اليوم كاملاً من الفجر، ويجوز في صيام
              التطوّع إنشاؤها نهاراً قبل الزوال عند الجمهور ما لم يتناول مفطراً
              منذ الفجر (رواه مسلم)، ويُكتب الأجر حينها من وقت النية.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">حفظ اللسان والجوارح:</strong>{" "}
              البعد عن اللغو والغيبة والجدال، وقول «إني صائم» عند الاستفزاز
              (متفق عليه).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">تعجيل الفطر:</strong> المبادرة
              بالإفطار فور تحقق غروب الشمس على رطب أو تمر أو ماء، والإكثار من
              الدعاء.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">الأيام المستحبة:</strong>{" "}
              الاثنين والخميس، الأيام البيض (١٣، ١٤، ١٥ هجرياً)، ستة من شوال،
              عرفة لغير الحاج، وعاشوراء — مع اجتناب الأيام المنهي عن صيامها
              (يومي العيد وأيام التشريق الثلاثة).
            </span>
          </li>
        </ul>

        <DuaBox
          title="دعاء الإفطار الثابت"
          dua={DUA_IFTAR}
          source="رواه أبو داود (٢٣٥٧)"
          note="حسّنه الدارقطني وابن حجر والألباني وصححه ابن باز"
        />
      </section>

      {/* 2. Funeral Prayer & Following */}
      <section
        id="funeral"
        className="scroll-mt-20 space-y-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-7"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <Users aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-emerald-700">العمل الثاني</p>
            <h2 className="text-xl font-extrabold text-emerald-950">
              اتّباع الجنازة والصلاة عليها
            </h2>
          </div>
        </div>

        <p className="rounded-2xl bg-stone-50/90 p-3.5 text-xs leading-6 text-stone-700">
          <strong className="text-emerald-950">الفضل:</strong> قال ﷺ: «مَن شَهِدَ
          الجَنازَةَ حتَّى يُصلِّيَ علَيها فلَهُ قيراطٌ، ومَن شَهِدَها حتَّى
          تُدفَنَ فلَهُ قيراطانِ» قيل: وما القيراطان؟ قال: «مِثلُ الجَبَلَينِ
          العَظيمَينِ» <span className="text-stone-500">(متفق عليه)</span>.
        </p>

        {/* 4 Takbeers Summary */}
        <div className="rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4">
          <h3 className="text-sm font-extrabold text-emerald-950">
            كيفية صلاة الجنازة بإيجاز (٤ تكبيرات بدون ركوع ولا سجود)
          </h3>
          <ol className="mt-3 grid grid-cols-1 gap-2.5 text-xs leading-6 text-stone-700 sm:grid-cols-2">
            <li className="rounded-xl border border-stone-200/70 bg-white p-3">
              <strong className="text-emerald-900">١. التكبيرة الأولى:</strong>{" "}
              قراءة سورة الفاتحة (ويُستحب معها سورة قصيرة).
            </li>
            <li className="rounded-xl border border-stone-200/70 bg-white p-3">
              <strong className="text-emerald-900">٢. التكبيرة الثانية:</strong>{" "}
              الصلاة الإبراهيمية على النبي ﷺ كالتي في التشهد.
            </li>
            <li className="rounded-xl border border-stone-200/70 bg-white p-3">
              <strong className="text-emerald-900">٣. التكبيرة الثالثة:</strong>{" "}
              إخلاص الدعاء للميت بالمغفرة والرحمة والثبات.
            </li>
            <li className="rounded-xl border border-stone-200/70 bg-white p-3">
              <strong className="text-emerald-900">٤. التكبيرة الرابعة:</strong>{" "}
              يقف قليلاً (أو يدعو بدعاء عام قصير)، ثم يسلّم.
            </li>
          </ol>
        </div>

        <ul className="space-y-2.5 text-sm leading-7 text-stone-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">تكثير الصفوف:</strong> يُستحب
              أن يصطف المصلون ثلاثة صفوف فأكثر متى أمكن.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">السكينة والتفكّر:</strong>{" "}
              الصمت والخشوع أثناء التشييع، وتجنّب الضحك أو رفع الصوت بالحديث
              الدنيوي.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">آداب المقبرة والدفن:</strong>{" "}
              عدم الجلوس حتى تُوضع الجنازة على الأرض، والمشاركة في حثو ثلاث
              حثيات من التراب عند الرأس بعد الدفن (دون تخصيص ذكر معيّن لعدم
              ثبوته).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">
                الوقوف والدعاء بعد الدفن فرادى:
              </strong>{" "}
              كان النبي ﷺ إذا فرغ من دفن الميت وقف عليه وقال: «استغفِروا
              لأخيكُم، وسَلوا لهُ التَّثبيتَ؛ فإنَّهُ الآنَ يُسأَلُ» (رواه أبو
              داود وصححه الحاكم والألباني)، ويُسن أن يدعو كل شخص بنفسه فرادى.
            </span>
          </li>
        </ul>

        <div className="space-y-3">
          <DuaBox
            title="من أجمع أدعية الميت في صلاة الجنازة"
            dua={DUA_JANAZAH}
            source="رواه مسلم"
          />
          <DuaBox
            title="الدعاء عند القبر بعد الدفن (فرادى)"
            dua={DUA_AFTER_BURIAL}
            source="رواه أبو داود (٣٢٢١) وصححه الألباني"
          />
        </div>
      </section>

      {/* 3. Feeding the Needy */}
      <section
        id="feeding"
        className="scroll-mt-20 space-y-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-7"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <HeartHandshake aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-emerald-700">العمل الثالث</p>
            <h2 className="text-xl font-extrabold text-emerald-950">
              إطعام المسكين والصدقة
            </h2>
          </div>
        </div>

        <p className="rounded-2xl bg-stone-50/90 p-3.5 text-xs leading-6 text-stone-700">
          <strong className="text-emerald-950">الفضل:</strong> سُئل النبي ﷺ أيُّ
          الإسلام خير؟ قال: «تُطعِمُ الطَّعامَ، وتَقرأُ السَّلامَ على مَن عَرَفتَ
          ومَن لم تَعرِف» <span className="text-stone-500">(متفق عليه)</span>،
          وقال تعالى: ﴿وَيُطْعِمُونَ الطَّعَامَ عَلَى حُبِّهِ مِسْكِينًا
          وَيَتِيمًا وَأَسِيرًا﴾.
        </p>

        <ul className="space-y-2.5 text-sm leading-7 text-stone-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">الإخلاص وصدقة السر:</strong>{" "}
              إخفاء الصدقة أبعد عن الرياء وأقرب للقبول، ويدخل صاحبها في السبعة
              الذين يظلهم الله في ظله (متفق عليه).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">تقديم الطيّب:</strong> اختيار
              طعام جيد ونظيف مما تحب أن تأكله؛ لقوله تعالى: ﴿لَنْ تَنَالُوا
              الْبِرَّ حَتَّى تُنْفِقُوا مِمَّا تُحِبُّونَ﴾.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">
                البدء بالأقربين ثم الجيران والمتعففين:
              </strong>{" "}
              الصدقة على القريب المحتاج صدقة وصلة، ويُتحرّى بها المتعففون الذين
              لا يسألون الناس إلحافاً.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">
                حفظ كرامة المحتاج وعدم المنّ:
              </strong>{" "}
              تقديم الطعام بلطف وابتسامة، وتجنّب أي منّ أو أذى أو تصوير يُحرج
              المحتاج.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">التيسير:</strong> لا يُشترط
              مبلغ كبير؛ وجبة بسيطة، أو تمر وماء بنية صادقة تفي بالغرض وتُدخل
              السرور.
            </span>
          </li>
        </ul>
      </section>

      {/* 4. Visiting the Sick */}
      <section
        id="visiting"
        className="scroll-mt-20 space-y-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-7"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <HeartPulse aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-emerald-700">العمل الرابع</p>
            <h2 className="text-xl font-extrabold text-emerald-950">
              عيادة المريض
            </h2>
          </div>
        </div>

        <p className="rounded-2xl bg-stone-50/90 p-3.5 text-xs leading-6 text-stone-700">
          <strong className="text-emerald-950">الفضل:</strong> قال ﷺ: «إنَّ
          المُسلِمَ إذا عادَ أخاهُ المُسلِمَ لم يَزَل في خُرفَةِ الجَنَّةِ حتَّى
          يَرجِعَ» <span className="text-stone-500">(رواه مسلم)</span>، وورد
          أيضاً: «ما مِن مُسلِمٍ يَعودُ مُسلِمًا غُدوَةً إلَّا صلَّى عليهِ سَبعونَ
          ألفَ مَلَكٍ حتَّى يُمسيَ، وإن عادَهُ عَشيَّةً إلَّا صلَّى عليهِ
          سَبعونَ ألفَ مَلَكٍ حتَّى يُصبِحَ»{" "}
          <span className="text-stone-500">
            (رواه الترمذي وأحمد وحسّنه الترمذي وصححه الألباني)
          </span>
          .
        </p>

        <ul className="space-y-2.5 text-sm leading-7 text-stone-700">
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">اختيار الوقت المناسب:</strong>{" "}
              مراعاة أوقات راحة المريض وأهله، والالتزام بمواعيد الزيارة الرسمية
              في المستشفيات.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">
                تخفيف الجلوس وعدم الإطالة:
              </strong>{" "}
              السنة ألا يطيل الزائر الجلوس حتى لا يُرهق المريض أو يُحرج أهله،
              إلا إذا أنس المريض ببقائه.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">
                بثّ الأمل والتفاؤل وتقليل الأسئلة:
              </strong>{" "}
              التبشير بالعافية والأجر، وتجنّب كثرة الاستفسار عن تفاصيل المرض أو
              سرد قصص مُحبِطة.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2
              aria-hidden="true"
              className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700"
            />
            <span>
              <strong className="text-emerald-950">التيسير عند التعذّر:</strong>{" "}
              إن لم تعرف مريضاً من الأقارب أو المعارف، يمكن زيارة مرضى المستشفيات
              العامة في أوقات الزيارة بلطف واحترام كامل لخصوصيتهم.
            </span>
          </li>
        </ul>

        <div className="space-y-3">
          <DuaBox
            title="دعاء عيادة المريض الثابت في الصحيح"
            dua={DUA_SICK_BUKHARI}
            source="رواه البخاري"
          />
          <DuaBox
            title="دعاء الشفاء عند المريض (يُقال سبع مرات)"
            dua={DUA_SICK_SEVEN}
            source="رواه أبو داود والترمذي"
            note="حسّنه الترمذي وصححه الحاكم والألباني"
          />
        </div>
      </section>
    </div>
  );
}
