export default function AppLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="جاري التحميل"
      className="mx-auto flex min-h-[55vh] max-w-5xl flex-col gap-5 px-4 py-8 sm:px-6"
    >
      {/* Subtle branded loading indicator */}
      <div className="flex items-center justify-center gap-2.5 py-2 text-xs font-semibold text-emerald-800">
        <span className="relative flex h-3 w-3">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-700" />
        </span>
        <span>جاري تحميل الصفحة…</span>
      </div>

      {/* Smooth skeleton layout */}
      <div className="animate-pulse space-y-5">
        <div className="space-y-2.5">
          <div className="h-7 w-48 rounded-xl bg-stone-200/80" />
          <div className="h-4 w-72 max-w-full rounded-lg bg-stone-200/60" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-3 rounded-3xl border border-stone-200/80 bg-white p-5">
            <div className="flex items-center gap-2">
              <div className="h-6 w-20 rounded-full bg-emerald-100" />
              <div className="h-6 w-16 rounded-full bg-amber-100" />
            </div>
            <div className="h-5 w-3/4 rounded-lg bg-stone-200/80" />
            <div className="h-4 w-1/2 rounded-lg bg-stone-100" />
            <div className="h-10 w-full rounded-2xl bg-stone-100" />
          </div>

          <div className="space-y-3 rounded-3xl border border-stone-200/80 bg-white p-5">
            <div className="flex items-center gap-2">
              <div className="h-6 w-24 rounded-full bg-emerald-100" />
              <div className="h-6 w-16 rounded-full bg-amber-100" />
            </div>
            <div className="h-5 w-2/3 rounded-lg bg-stone-200/80" />
            <div className="h-4 w-1/2 rounded-lg bg-stone-100" />
            <div className="h-10 w-full rounded-2xl bg-stone-100" />
          </div>
        </div>
      </div>
    </div>
  );
}
