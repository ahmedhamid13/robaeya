"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, Loader2, Sparkles } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { generateStatusCardBlob } from "@/lib/status-card";

interface StatusCardButtonProps {
  isSolo: boolean;
  eventDateLabel: string;
  siteLabel?: string;
}

export function StatusCardButton({
  isSolo,
  eventDateLabel,
  siteLabel = "robaeya.vercel.app",
}: StatusCardButtonProps) {
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<"saved" | "shared" | "error" | null>(
    null
  );
  const busyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revokeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBlobUrlRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (revokeTimerRef.current) clearTimeout(revokeTimerRef.current);
      if (lastBlobUrlRef.current) {
        URL.revokeObjectURL(lastBlobUrlRef.current);
        lastBlobUrlRef.current = null;
      }
    };
  }, []);

  const showTemporaryFeedback = (next: "saved" | "shared") => {
    if (!isMountedRef.current) return;
    setFeedback(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (isMountedRef.current) setFeedback(null);
    }, 3000);
  };

  const handleGenerateAndShare = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setGenerating(true);
    setFeedback(null);

    try {
      const blob = await generateStatusCardBlob({
        isSolo,
        eventDateLabel,
        siteLabel,
      });
      if (!isMountedRef.current) return;

      const file = new File([blob], "robaeya-status.png", {
        type: "image/png",
      });

      const shareTitle = "رُبَاعِيَّة — تقبّل الله";
      const shareText = isSolo
        ? "تقبّل الله — أتممت رُبَاعِيَّتي اليوم بحمد الله 🌙\n«ما اجتَمَعنَ في امرِئٍ إلَّا دَخَلَ الجَنَّةَ» — رواه مسلم"
        : "تقبّل الله — أتممنا رُبَاعِيَّة اليوم بحمد الله 🌙\n«ما اجتَمَعنَ في امرِئٍ إلَّا دَخَلَ الجَنَّةَ» — رواه مسلم";

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: shareTitle,
            text: shareText,
          });
          if (!isMountedRef.current) return;
          showTemporaryFeedback("shared");
          trackEvent("status_card_download", { method: "share", is_solo: isSolo });
          return;
        } catch (err) {
          if (!isMountedRef.current) return;
          if (err instanceof DOMException && err.name === "AbortError") {
            return; // User cancelled share sheet
          }
          // Fall through to clean PNG download
        }
      }

      if (!isMountedRef.current) return;
      if (lastBlobUrlRef.current) {
        URL.revokeObjectURL(lastBlobUrlRef.current);
      }
      const blobUrl = URL.createObjectURL(blob);
      lastBlobUrlRef.current = blobUrl;
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = "robaeya-status.png";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (revokeTimerRef.current) clearTimeout(revokeTimerRef.current);
      revokeTimerRef.current = setTimeout(() => {
        if (lastBlobUrlRef.current === blobUrl) {
          lastBlobUrlRef.current = null;
        }
        URL.revokeObjectURL(blobUrl);
      }, 30000);

      showTemporaryFeedback("saved");
      trackEvent("status_card_download", { method: "download", is_solo: isSolo });
    } catch {
      if (isMountedRef.current) setFeedback("error");
    } finally {
      busyRef.current = false;
      if (isMountedRef.current) setGenerating(false);
    }
  };

  return (
    <div className="flex w-full flex-col items-stretch gap-1.5 sm:inline-flex sm:w-auto sm:items-start">
      <button
        type="button"
        onClick={handleGenerateAndShare}
        disabled={generating}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-900 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70 sm:w-auto"
      >
        {generating ? (
          <Loader2
            aria-hidden="true"
            className="h-4 w-4 animate-spin text-amber-300"
          />
        ) : feedback === "saved" || feedback === "shared" ? (
          <Check aria-hidden="true" className="h-4 w-4 text-amber-300" />
        ) : (
          <Sparkles aria-hidden="true" className="h-4 w-4 text-amber-300" />
        )}
        <span>
          {generating
            ? "جارٍ تجهيز البطاقة..."
            : feedback === "saved"
              ? "تم حفظ البطاقة ✓"
              : feedback === "shared"
                ? "تمت مشاركة البطاقة ✓"
                : "مشاركة بطاقة الحالة (واتساب)"}
        </span>
        {!generating && feedback === null && (
          <Download
            aria-hidden="true"
            className="h-3.5 w-3.5 opacity-80"
          />
        )}
      </button>

      {feedback === "error" && (
        <span role="alert" className="text-[11px] font-semibold text-red-700">
          تعذر إنشاء البطاقة الآن. حاول مرة أخرى.
        </span>
      )}

      <span className="sr-only" role="status" aria-live="polite">
        {feedback === "saved"
          ? "تم حفظ بطاقة الحالة بنجاح"
          : feedback === "shared"
            ? "تمت مشاركة بطاقة الحالة بنجاح"
            : feedback === "error"
              ? "تعذر إنشاء بطاقة الحالة"
              : ""}
      </span>
    </div>
  );
}
