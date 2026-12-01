import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { computeProgressStats } from '../lib/taskSelectors';
import { getTodayIsoDate } from '../lib/validation';
import type { TaskItem } from '../types/task';

interface ProgressAnalyticsProps {
  tasks: TaskItem[];
  loading: boolean;
}

export function ProgressAnalytics({ tasks, loading }: ProgressAnalyticsProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const todayIso = getTodayIsoDate();
  const nowMs = Date.now();
  const stats = computeProgressStats(tasks, todayIso, nowMs);
  const pendingTasks = tasks.filter((t) => t.status === 'pending');

  const maxDayCount = Math.max(1, ...stats.sevenDayTrend.map((d) => d.count));

  if (loading) {
    return (
      <section aria-label="Progress summary loading" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 animate-pulse"
          >
            <div className="h-3 w-24 bg-slate-200 dark:bg-slate-800 rounded mb-3" />
            <div className="h-6 w-14 bg-slate-200 dark:bg-slate-800 rounded" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <section aria-label="Task progress metrics" className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Pending Tasks
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.pendingCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.highPendingCount} high priority
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Completed Today
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {stats.completedTodayCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.completedCount} total done
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Due &amp; Overdue
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                stats.overdueCount > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {stats.dueTodayCount + stats.overdueCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.overdueCount} overdue · {stats.activeRemindersCount} alerts
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Completion Rate
            </p>
            <button
              type="button"
              onClick={() => setShowBreakdown((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              {showBreakdown ? 'Hide trend' : '7-day trend'}
              {showBreakdown ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.completionRate}%
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {stats.completedCount}/{stats.totalCount}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
              style={{ width: `${stats.completionRate}%` }}
            />
          </div>
        </div>
      </div>

      {showBreakdown && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-7">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                7-Day Completion Activity
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Tasks completed per day
              </span>
            </div>
            <div className="grid grid-cols-7 gap-3 items-end h-28 pt-2">
              {stats.sevenDayTrend.map((day) => {
                const heightPct = day.count === 0 ? 6 : Math.round((day.count / maxDayCount) * 100);
                const isToday = day.iso === todayIso;
                return (
                  <div key={day.iso} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {day.count}
                    </span>
                    <div className="w-full max-w-[32px] h-16 flex items-end bg-slate-100 dark:bg-slate-800/80 rounded-md overflow-hidden">
                      <div
                        className={`w-full rounded-t-sm transition-all duration-300 ${
                          day.count === 0
                            ? 'bg-slate-200 dark:bg-slate-700'
                            : isToday
                            ? 'bg-blue-600 dark:bg-blue-500'
                            : 'bg-emerald-600/85 dark:bg-emerald-500/85'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[11px] ${
                        isToday
                          ? 'font-semibold text-blue-600 dark:text-blue-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-5 md:border-l md:border-slate-200 dark:md:border-slate-800 md:pl-6 flex flex-col justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Pending Priority Breakdown
            </h2>
            <div className="space-y-3">
              {(['high', 'medium', 'low'] as const).map((p) => {
                const count = pendingTasks.filter((t) => t.priority === p).length;
                const pct = pendingTasks.length > 0 ? Math.round((count / pendingTasks.length) * 100) : 0;
                const barClass =
                  p === 'high'
                    ? 'bg-red-600 dark:bg-red-500'
                    : p === 'medium'
                    ? 'bg-amber-500 dark:bg-amber-400'
                    : 'bg-slate-500 dark:bg-slate-400';
                return (
                  <div key={p} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                        {p} priority
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className={`h-full ${barClass}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
