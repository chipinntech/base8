export default function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex animate-pulse">
      {/* 1. Desktop Sidebar Skeleton */}
      <aside className="hidden lg:flex flex-col h-screen w-68 sm:w-72 bg-[#07090C] border-r border-white/10 shrink-0 select-none">
        {/* Brand Header */}
        <div className="px-5 h-16 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-800" />
            <div className="h-5 w-20 bg-slate-800 rounded" />
          </div>
          <div className="h-4 w-12 bg-slate-800/80 rounded" />
        </div>

        {/* Workspace Switcher Skeleton */}
        <div className="p-4 border-b border-white/10">
          <div className="flex items-center justify-between mb-2">
            <div className="h-3 w-16 bg-slate-800 rounded" />
            <div className="h-3 w-12 bg-slate-800/60 rounded" />
          </div>
          <div className="flex items-center gap-3 p-2.5 rounded-xl border border-white/10 bg-[#12171F]">
            <div className="w-9 h-9 rounded-lg bg-slate-800 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-28 bg-slate-800 rounded" />
              <div className="h-2.5 w-20 bg-slate-800/60 rounded" />
            </div>
          </div>
        </div>

        {/* Nav Items Skeleton */}
        <div className="flex-1 px-3.5 py-4 space-y-2">
          {[
            { w: 'w-24', badge: false },
            { w: 'w-28', badge: true },
            { w: 'w-32', badge: true },
            { w: 'w-28', badge: false },
            { w: 'w-20', badge: false },
          ].map((item, idx) => (
            <div
              key={idx}
              className={`flex items-center justify-between px-3.5 py-3 rounded-xl ${
                idx === 0 ? 'bg-white/10 border-l-3 border-slate-700' : 'bg-transparent'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 rounded-md bg-slate-800" />
                <div className={`h-3.5 ${item.w} bg-slate-800 rounded`} />
              </div>
              {item.badge && <div className="h-4 w-9 bg-slate-800/80 rounded-md" />}
            </div>
          ))}
        </div>

        {/* User Footer Skeleton */}
        <div className="p-3.5 border-t border-white/10 bg-[#0A0D10] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-slate-800" />
            <div className="space-y-1">
              <div className="h-3 w-24 bg-slate-800 rounded" />
              <div className="h-2.5 w-16 bg-slate-800/60 rounded" />
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-7 h-7 rounded-lg bg-slate-800" />
            <div className="w-7 h-7 rounded-lg bg-slate-800" />
          </div>
        </div>
      </aside>

      {/* 2. Main Workspace Skeleton */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Skeleton */}
        <header className="h-14 bg-white border-b border-slate-200/90 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="h-4 w-32 bg-slate-200 rounded" />
            <div className="h-5 w-28 bg-emerald-100/70 rounded-full hidden sm:block" />
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-24 bg-slate-100 rounded-xl" />
            <div className="h-8 w-8 bg-slate-100 rounded-xl" />
            <div className="h-8 w-28 bg-slate-900/10 rounded-xl" />
          </div>
        </header>

        {/* Content Body Skeleton */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Welcome Banner Skeleton */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
            <div className="space-y-2">
              <div className="h-7 w-48 bg-slate-200 rounded-lg" />
              <div className="h-3.5 w-64 bg-slate-200/70 rounded" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-9 w-32 bg-slate-200 rounded-xl" />
              <div className="h-9 w-28 bg-slate-200 rounded-xl" />
            </div>
          </div>

          {/* 4 Metric Cards Grid Skeleton */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="h-3 w-20 bg-slate-200 rounded" />
                  <div className="w-7 h-7 rounded-lg bg-slate-100" />
                </div>
                <div className="h-8 w-32 bg-slate-200 rounded-lg" />
                <div className="flex items-center gap-2 pt-1">
                  <div className="h-3.5 w-16 bg-slate-100 rounded" />
                  <div className="h-3.5 w-12 bg-slate-100 rounded" />
                </div>
              </div>
            ))}
          </div>

          {/* Middle Row: 7-Day Performance Chart & Conversion Funnel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart Skeleton (7 cols) */}
            <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1.5">
                  <div className="h-4 w-36 bg-slate-200 rounded" />
                  <div className="h-3 w-56 bg-slate-100 rounded" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-12 bg-slate-200 rounded" />
                  <div className="h-3 w-12 bg-slate-200 rounded" />
                </div>
              </div>

              {/* Bar Chart Bars Skeleton */}
              <div className="h-52 flex items-end justify-between gap-3 pt-6 pb-2 border-b border-slate-100">
                {[45, 75, 55, 90, 65, 80, 50].map((h, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2">
                    <div
                      className="w-full max-w-[32px] rounded-t-lg bg-slate-200/80"
                      style={{ height: `${h}%` }}
                    />
                    <div className="h-2.5 w-6 bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
            </div>

            {/* Funnel Skeleton (5 cols) */}
            <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="h-4 w-32 bg-slate-200 rounded" />
                  <div className="h-3 w-44 bg-slate-100 rounded" />
                </div>
                <div className="h-7 w-20 bg-slate-100 rounded-lg" />
              </div>

              {/* Tiered Funnel Layers Skeleton */}
              <div className="space-y-2.5 py-2">
                {[
                  { w: 'w-full', h: 'h-11', bg: 'bg-slate-800/15' },
                  { w: 'w-5/6 mx-auto', h: 'h-11', bg: 'bg-sky-500/15' },
                  { w: 'w-4/6 mx-auto', h: 'h-11', bg: 'bg-teal-500/15' },
                  { w: 'w-3/6 mx-auto', h: 'h-11', bg: 'bg-emerald-500/20' },
                ].map((tier, idx) => (
                  <div
                    key={idx}
                    className={`${tier.w} ${tier.h} ${tier.bg} rounded-xl flex items-center justify-between px-4`}
                  >
                    <div className="h-3 w-24 bg-slate-300/60 rounded" />
                    <div className="h-3.5 w-8 bg-slate-300/80 rounded" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Table Skeleton: Recent Orders / Campaigns */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <div className="h-4 w-36 bg-slate-200 rounded" />
                <div className="h-3 w-48 bg-slate-100 rounded" />
              </div>
              <div className="h-8 w-24 bg-slate-100 rounded-xl" />
            </div>

            <div className="divide-y divide-slate-100">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-100" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 bg-slate-200 rounded" />
                      <div className="h-2.5 w-20 bg-slate-100 rounded" />
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="h-4 w-16 bg-slate-200 rounded" />
                    <div className="h-5 w-20 bg-emerald-100/70 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
