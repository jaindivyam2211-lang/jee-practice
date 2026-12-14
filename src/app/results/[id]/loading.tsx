export default function ResultsLoading() {
  return (
    <div className="bleed space-y-8 py-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse">
      <div className="flex items-end justify-between gap-6 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl bg-slate-200 h-12 rounded dark:bg-slate-800" />
          <p className="mt-2 text-slate-600 dark:text-slate-400 bg-slate-200 h-6 rounded w-1/2 dark:bg-slate-800" />
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 bg-slate-200 h-4 rounded w-1/3 dark:bg-slate-800" />
          <p className="font-mono-nums text-4xl font-semibold tabular-nums bg-slate-200 h-14 rounded dark:bg-slate-800" />
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-semibold bg-slate-200 h-8 rounded dark:bg-slate-800" />
            <span className="text-xs text-slate-500 bg-slate-200 h-4 rounded w-1/4 dark:bg-slate-800" />
          </div>

          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="details-card group rounded-xl border border-slate-200 p-4 transition-shadow open:shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mt-4 space-y-4">
                <div className="h-8 w-full bg-slate-200 rounded dark:bg-slate-800" />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                    <div className="h-3 w-full bg-slate-200 rounded dark:bg-slate-800" />
                    <div className="h-3 w-1/2 bg-slate-200 rounded dark:bg-slate-800" />
                  </div>
                  <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
                    <div className="h-3 w-full bg-slate-200 rounded dark:bg-slate-800" />
                    <div className="h-3 w-1/2 bg-slate-200 rounded dark:bg-slate-800" />
                  </div>
                </div>
                <div className="h-4 w-1/3 bg-slate-200 rounded dark:bg-slate-800 mt-2" />
              </div>
            </div>
          ))}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold bg-slate-200 h-5 rounded dark:bg-slate-800" />
            <div className="mt-2 space-y-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-8 w-3/4 bg-slate-200 rounded dark:bg-slate-800" />
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
