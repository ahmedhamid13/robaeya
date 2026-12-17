"use client";

import { useRef, useState } from "react";
import { Download, Play } from "lucide-react";

/**
 * Lightweight click-to-play 30-second promo video card.
 * Uses `preload="none"` + 56 KB poster image so zero video bandwidth/RAM
 * is consumed until the visitor explicitly taps Play.
 */
export function PromoVideoCard() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [started, setStarted] = useState(false);

  const handlePlayClick = () => {
    setStarted(true);
    const el = videoRef.current;
    if (el) {
      void el.play().catch(() => {});
    }
  };

  return (
    <section
      aria-label="فيديو تعريفي بتطبيق رُبَاعِيَّة"
      className="mx-auto max-w-4xl px-4 pb-8 sm:px-6"
    >
      <div className="overflow-hidden rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-7">
        <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
          {/* Copy & Actions */}
          <div className="space-y-3 text-center sm:col-span-7 sm:text-right">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50/80 px-3 py-1 text-xs font-bold text-amber-900">
              <span>٣٠ ثانية فقط</span>
            </span>
            <h2 className="text-xl font-extrabold text-emerald-950 sm:text-2xl">
              تعرّف على فكرة رُبَاعِيَّة سريعاً
            </h2>
            <p className="text-sm leading-7 text-stone-600">
              مقطع قصير يوضح كيف تجمع الأعمال الأربعة في يوم واحد مع مجموعة
              صغيرة قريبة منك — ويمكنك تحميله ومشاركته مع أصحابك بنية الدلالة
              على الخير.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1 sm:justify-start">
              {!started && (
                <button
                  type="button"
                  onClick={handlePlayClick}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-900"
                >
                  <Play aria-hidden="true" className="h-4 w-4 fill-current" />
                  <span>تشغيل المقطع</span>
                </button>
              )}
              <a
                href="/video/robaeya-promo.mp4"
                download="robaeya-promo-30s.mp4"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-bold text-emerald-900 transition hover:border-emerald-300 hover:bg-emerald-50/70"
              >
                <Download aria-hidden="true" className="h-4 w-4 text-emerald-700" />
                <span>تحميل المقطع للمشاركة</span>
              </a>
            </div>
          </div>

          {/* Sleek 9:16 Phone-Framed Video Player */}
          <div className="flex justify-center sm:col-span-5">
            <div className="relative w-full max-w-[240px] overflow-hidden rounded-[28px] border-4 border-emerald-900/20 bg-[#022119] shadow-md sm:max-w-[260px]">
              <video
                ref={videoRef}
                src="/video/robaeya-promo.mp4"
                poster="/video/robaeya-promo-poster.jpg"
                preload="none"
                playsInline
                controls={started}
                onPlay={() => setStarted(true)}
                className="aspect-[9/16] w-full bg-[#022119] object-cover"
              />
              {!started && (
                <button
                  type="button"
                  onClick={handlePlayClick}
                  aria-label="تشغيل الفيديو التعريفي لتطبيق رُبَاعِيَّة"
                  className="group absolute inset-0 flex items-center justify-center bg-black/20 transition hover:bg-black/10"
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-400 text-[#022c22] shadow-lg ring-4 ring-amber-400/30 transition group-hover:scale-105">
                    <Play
                      aria-hidden="true"
                      className="h-7 w-7 translate-x-0.5 fill-current"
                    />
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
