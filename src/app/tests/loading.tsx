export default function TestsLoading() {
  return (
    <div className="space-y-6 py-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-semibold tracking-tight animate-pulse">Tests</h1>
      </div>
      <div className="space-y-3">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="spot flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900 animate-pulse">
            <div className="min-w-0 space-y-2">
              <div className="h-4 w-3/4 bg-slate-200 rounded dark:bg-slate-800" />
              <div className="h-3 w-1/2 bg-slate-200 rounded dark:bg-slate-800" />
            </div>
            <div className="text-right">
              <div className="h-4 w-16 bg-slate-200 rounded dark:bg-slate-800" />
              <div className="h-3 w-8 bg-slate-200 rounded dark:bg-slate-800" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
