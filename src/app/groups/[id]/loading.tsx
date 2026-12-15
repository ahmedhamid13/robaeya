export default function GroupDetailLoading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse space-y-5 px-4 py-6 sm:px-6 md:py-8">
      <div className="h-5 w-36 rounded-lg bg-stone-200/80" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="space-y-4 rounded-3xl border border-stone-200/80 bg-white p-6">
            <div className="flex gap-2">
              <div className="h-6 w-20 rounded-full bg-emerald-100" />
              <div className="h-6 w-24 rounded-full bg-amber-100" />
            </div>
            <div className="h-7 w-2/3 rounded-lg bg-stone-200" />
            <div className="h-4 w-1/2 rounded bg-stone-100" />
            <div className="h-[200px] w-full rounded-2xl bg-stone-100" />
          </div>
          <div className="h-36 rounded-3xl border border-stone-200/80 bg-white p-6" />
        </div>
        <div className="lg:col-span-5">
          <div className="h-72 rounded-3xl border border-stone-200/80 bg-white p-6" />
        </div>
      </div>
    </div>
  );
}
