import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, Plus, SlidersHorizontal, Star } from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  getTodayIsoDate,
  PRIORITY_LABELS,
  TITLE_MAX,
} from '../lib/validation';
import type { Priority, TaskCategory, TaskDraft } from '../types/task';

interface QuickAddBarProps {
  defaultDueDate?: string;
  defaultImportant?: boolean;
  defaultCategory?: TaskCategory;
  defaultPriority?: Priority;
  onCreateTask: (draft: TaskDraft) => Promise<void>;
  onOpenDetailedModal: (prefill: TaskDraft) => void;
}

export function QuickAddBar({
  defaultDueDate = '',
  defaultImportant = false,
  defaultCategory = 'work',
  defaultPriority = 'medium',
  onCreateTask,
  onOpenDetailedModal,
}: QuickAddBarProps) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>(defaultPriority);
  const [category, setCategory] = useState<TaskCategory>(defaultCategory);
  const [dueDate, setDueDate] = useState<string>(defaultDueDate || getTodayIsoDate());
  const [isImportant, setIsImportant] = useState<boolean>(defaultImportant);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPriority(defaultPriority);
  }, [defaultPriority]);

  useEffect(() => {
    setCategory(defaultCategory);
  }, [defaultCategory]);

  useEffect(() => {
    setIsImportant(defaultImportant);
  }, [defaultImportant]);

  useEffect(() => {
    setDueDate(defaultDueDate);
  }, [defaultDueDate]);

  const buildCurrentDraft = (): TaskDraft => ({
    title: title.trim(),
    description: '',
    priority,
    status: 'pending',
    category,
    isImportant,
    dueDate,
    reminderAt: null,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Enter a task title before adding.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreateTask(buildCurrentDraft());
      setTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5"
    >
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="flex-1 flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Add a daily task or important activity..."
            aria-label="New task title"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 dark:focus:border-blue-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            aria-label="Task priority"
            className="px-2.5 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
          >
            {(['high', 'medium', 'low'] as const).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]} Priority
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as TaskCategory)}
            aria-label="Task category"
            className="px-2.5 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>

          <label className="relative inline-flex items-center">
            <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label="Due date"
              className="pl-8 pr-2 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
            />
          </label>

          <button
            type="button"
            onClick={() => setIsImportant((v) => !v)}
            aria-pressed={isImportant}
            title={isImportant ? 'Marked as important' : 'Mark as important'}
            className={`p-2 rounded-lg border transition-colors ${
              isImportant
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-600 dark:text-amber-400'
                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <Star className={`w-4 h-4 ${isImportant ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onOpenDetailedModal(buildCurrentDraft())}
            title="Add notes and reminder time"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Reminder
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {submitting ? 'Saving...' : 'Add Task'}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 px-1">
          {error}
        </p>
      )}
    </form>
  );
}
