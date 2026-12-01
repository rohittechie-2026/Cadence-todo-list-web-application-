import { BellRing, Check, Clock, X } from 'lucide-react';
import type { TaskItem } from '../types/task';

interface ReminderAlertBannerProps {
  dueReminders: TaskItem[];
  onComplete: (task: TaskItem) => void;
  onSnooze: (task: TaskItem, minutes: number) => void;
  onDismiss: (task: TaskItem) => void;
}

export function ReminderAlertBanner({
  dueReminders,
  onComplete,
  onSnooze,
  onDismiss,
}: ReminderAlertBannerProps) {
  if (dueReminders.length === 0) return null;

  return (
    <section
      aria-label="Active reminders"
      className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 rounded-xl divide-y divide-amber-200/80 dark:divide-amber-800/50"
    >
      {dueReminders.map((task) => {
        const reminderTimeLabel = task.reminderAt
          ? task.reminderAt.toDate().toLocaleTimeString(undefined, {
              hour: '2-digit',
              minute: '2-digit',
            })
          : '';
        return (
          <div
            key={task.id}
            className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {task.title}
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300 font-mono tabular-nums">
                  Reminder due at {reminderTimeLabel} · {task.priority} priority
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onComplete(task)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Mark Done
              </button>
              <button
                type="button"
                onClick={() => onSnooze(task, 15)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5" />
                Snooze 15m
              </button>
              <button
                type="button"
                onClick={() => onSnooze(task, 60)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5" />
                1h
              </button>
              <button
                type="button"
                onClick={() => onDismiss(task)}
                aria-label={`Dismiss reminder for ${task.title}`}
                className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 rounded-lg hover:bg-amber-100/80 dark:hover:bg-amber-900/40 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
