"use client";

import { useEffect, useId } from "react";
import { Loader2, X } from "lucide-react";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "primary" | "danger" | "amber";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const VARIANT_CLASSES = {
  primary: "bg-emerald-800 hover:bg-emerald-900 text-white",
  danger: "bg-red-600 hover:bg-red-700 text-white",
  amber: "bg-amber-700 hover:bg-amber-800 text-white",
};

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "تراجع",
  variant = "primary",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={() => {
        if (!loading) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pb-safe max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white px-6 pt-3 pb-6 shadow-2xl sm:rounded-3xl sm:pt-6"
      >
        {/* Mobile bottom-sheet handle */}
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-stone-200 sm:hidden" />

        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 id={titleId} className="text-base font-extrabold text-emerald-950">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="إغلاق"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="text-sm leading-6 text-stone-600">{description}</div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition active:scale-[0.99] disabled:opacity-60 ${VARIANT_CLASSES[variant]}`}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
