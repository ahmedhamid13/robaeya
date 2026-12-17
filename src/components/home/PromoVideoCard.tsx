"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, Sparkles } from "lucide-react";

/**
 * Seamless emerald showcase section featuring the 30-second animated promo video.
 * Autoplays muted in a loop only when visible & tab is active (respecting prefers-reduced-motion),
 * with balanced responsive layout across mobile (360px), tablet (768px), and desktop (1280px+).
 */
export function PromoVideoCard() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const userPausedRef = useRef(false);
  const isIntersectingRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    const section = sectionRef.current;
    if (!video || !section) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      userPausedRef.current = true;
    }

    const tryPlay = () => {
      if (userPausedRef.current || document.hidden) return;
      void video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (!video.paused) {
          video.pause();
          setIsPlaying(false);
        }
      } else if (isIntersectingRef.current) {
        tryPlay();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    if (typeof IntersectionObserver === "undefined") {
      tryPlay();
      return () => {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isIntersectingRef.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          tryPlay();
        } else if (!video.paused) {
          video.pause();
          setIsPlaying(false);
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(section);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      userPausedRef.current = false;
      void video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      userPausedRef.current = true;
      video.pause();
      setIsPlaying(false);
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-label="فيديو تعريفي بتطبيق رُبَاعِيَّة"
      className="mx-auto max-w-5xl px-4 py-6 sm:px-6 md:py-10"
    >
      <div className="relative overflow-hidden rounded-3xl border border-emerald-800/40 bg-gradient-to-bl from-[#064e3b] via-[#043629] to-[#022119] p-6 text-[#faf8f5] shadow-md sm:p-8 md:p-10">
        {/* Subtle golden glow accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl"
        />

        <div className="relative grid grid-cols-1 items-center gap-8 md:grid-cols-12 md:gap-8 lg:gap-10">
          {/* Copy & Actions */}
          <div className="space-y-4 text-center md:col-span-7 md:text-right">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/15 px-3.5 py-1 text-xs font-bold text-[#fde68a]">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
              <span>رُبَاعِيَّة في ٣٠ ثانية</span>
            </span>

            <h2 className="text-2xl font-extrabold leading-snug text-white sm:text-3xl">
              تعرّف على فكرة التطبيق في نصف دقيقة
            </h2>

            <p className="mx-auto max-w-lg text-sm leading-7 text-[#d1fae5]/90 md:mx-0 sm:text-base">
              شاهد كيف تجمع الأعمال الأربعة في يوم واحد مع مجموعة صغيرة قريبة
              منك، ويمكنك تحميل المقطع ومشاركته مع أصحابك بنية الدلالة على
              الخير.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 md:justify-start">
              <a
                href="/video/robaeya-promo.mp4"
                download="robaeya-promo-30s.mp4"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-[#022c22] shadow-sm transition hover:bg-amber-300 focus-visible:outline-amber-300 sm:text-sm"
              >
                <Download aria-hidden="true" className="h-4 w-4" />
                <span>تحميل المقطع للمشاركة</span>
              </a>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "إيقاف المقطع مؤقتاً" : "تشغيل المقطع"}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 focus-visible:outline-amber-300 sm:text-sm"
              >
                {isPlaying ? (
                  <>
                    <Pause aria-hidden="true" className="h-4 w-4" />
                    <span>إيقاف مؤقت</span>
                  </>
                ) : (
                  <>
                    <Play aria-hidden="true" className="h-4 w-4 fill-current" />
                    <span>تشغيل</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Autoplaying Sleek 9:16 Phone Showcase */}
          <div className="flex justify-center md:col-span-5">
            <div className="relative w-full max-w-[240px] overflow-hidden rounded-[32px] border-[6px] border-[#11241e] bg-[#022119] shadow-2xl ring-1 ring-amber-400/40 sm:max-w-[260px] md:max-w-[240px] lg:max-w-[275px]">
              <video
                ref={videoRef}
                src="/video/robaeya-promo.mp4"
                poster="/video/robaeya-promo-poster.jpg"
                aria-label="فيديو تعريفي صامت بتطبيق رباعية في ٣٠ ثانية"
                muted
                loop
                playsInline
                preload="metadata"
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                className="aspect-[9/16] w-full bg-[#022119] object-cover"
              />
              <button
                type="button"
                onClick={togglePlay}
                tabIndex={-1}
                aria-hidden="true"
                className="absolute inset-0 cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
