import { useState } from 'react';
import {
  AlertCircle,
  Archive,
  Bell,
  Check,
  Edit3,
  Lock,
  Minus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  formatDueDateLabel,
  getTodayIsoDate,
  PRIORITY_LABELS,
} from '../lib/validation';
import type { TaskItem } from '../types/task';

interface TaskRowProps {
  task: TaskItem;
  onToggleComplete: (task: TaskItem) => void;
  onToggleImportant: (task: TaskItem) => void;
  onEdit: (task: TaskItem) => void;
  onArchive: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
}

export function TaskRow({
  task,
  onToggleComplete,
  onToggleImportant,
  onEdit,
  onArchive,
  onDelete,
}: TaskRowProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const todayIso = getTodayIsoDate();
  const isCompleted = task.status === 'completed';
  const isArchived = task.status === 'archived';
  const isDone = isCompleted || isArchived;
  const isOverdue = !isDone && Boolean(task.dueDate) && task.dueDate < todayIso;
  const isDueToday = !isDone && task.dueDate === todayIso;

  const reminderDate = task.reminderAt ? task.reminderAt.toDate() : null;
  const reminderLabel = reminderDate
    ? reminderDate.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const priorityColor =
    task.priority === 'high'
      ? 'text-red-600 dark:text-red-400'
      : task.priority === 'medium'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-slate-500 dark:text-slate-400';

  return (
    <div className="px-4 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <button
          type="button"
          disabled={isArchived}
          onClick={() => onToggleComplete(task)}
          aria-label={
            isArchived
              ? 'Task archived and locked'
              : isCompleted
              ? `Mark "${task.title}" as pending`
              : `Mark "${task.title}" as completed`
          }
          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
            isDone
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : 'border-slate-300 dark:border-slate-600 hover:border-blue-500 dark:hover:border-blue-400 bg-white dark:bg-slate-950'
          } ${isArchived ? 'opacity-70 cursor-not-allowed' : ''}`}
        >
          {isDone && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <p
              className={`text-sm font-medium leading-snug break-words ${
                isDone
                  ? 'line-through text-slate-400 dark:text-slate-500'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {task.title}
            </p>
          </div>

          {task.description && (
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
              {task.description}
            </p>
          )}

          {/* Zero-pill unboxed metadata with typographic separators */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className={`inline-flex items-center gap-1 font-medium ${priorityColor}`}>
              {task.priority === 'high' ? (
                <AlertCircle className="w-3 h-3 shrink-0" />
              ) : (
                <Minus className="w-3 h-3 shrink-0" />
              )}
              {PRIORITY_LABELS[task.priority]} priority
            </span>

            <span aria-hidden="true">·</span>
            <span>{CATEGORY_LABELS[task.category]}</span>

            {task.dueDate && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono tabular-nums ${
                    isOverdue
                      ? 'text-red-600 dark:text-red-400 font-medium'
                      : isDueToday
                      ? 'text-blue-600 dark:text-blue-400 font-medium'
                      : ''
                  }`}
                >
                  {isOverdue ? `Overdue (${formatDueDateLabel(task.dueDate, todayIso)})` : formatDueDateLabel(task.dueDate, todayIso)}
                </span>
              </>
            )}

            {reminderLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-700 dark:text-amber-300">
                  <Bell className="w-3 h-3 shrink-0" />
                  {reminderLabel}
                </span>
              </>
            )}

            {isArchived && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <Lock className="w-3 h-3 shrink-0" />
                  Archived
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {!isArchived && (
          <button
            type="button"
            onClick={() => onToggleImportant(task)}
            aria-pressed={task.isImportant}
            aria-label={task.isImportant ? 'Remove important mark' : 'Mark as important'}
            title={task.isImportant ? 'Important activity' : 'Mark as important'}
            className={`p-2 rounded-lg transition-colors ${
              task.isImportant
                ? 'text-amber-500 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-4 h-4 ${task.isImportant ? 'fill-current' : ''}`} />
          </button>
        )}

        {isCompleted && (
          <button
            type="button"
            onClick={() => onArchive(task)}
            title="Archive completed task (locks permanently)"
            aria-label={`Archive "${task.title}"`}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Archive className="w-4 h-4" />
          </button>
        )}

        {!isArchived && (
          <button
            type="button"
            onClick={() => onEdit(task)}
            title="Edit task & reminder"
            aria-label={`Edit "${task.title}"`}
            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        )}

        {confirmingDelete ? (
          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete(false);
                onDelete(task);
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors whitespace-nowrap"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            title="Delete task"
            aria-label={`Delete "${task.title}"`}
            className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
