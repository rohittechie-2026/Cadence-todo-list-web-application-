import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Star, X } from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  DESCRIPTION_MAX,
  PRIORITY_LABELS,
  TITLE_MAX,
  toDatetimeLocalValue,
} from '../lib/validation';
import type { Priority, TaskCategory, TaskDraft, TaskItem, TaskStatus } from '../types/task';

interface TaskModalProps {
  open: boolean;
  editingTask: TaskItem | null;
  prefill: TaskDraft | null;
  onClose: () => void;
  onSave: (draft: TaskDraft, existingTask: TaskItem | null) => Promise<void>;
}

export function TaskModal({
  open,
  editingTask,
  prefill,
  onClose,
  onSave,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [category, setCategory] = useState<TaskCategory>('work');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [isImportant, setIsImportant] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [reminderLocal, setReminderLocal] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setPriority(editingTask.priority);
      setCategory(editingTask.category);
      setStatus(editingTask.status);
      setIsImportant(editingTask.isImportant);
      setDueDate(editingTask.dueDate);
      setReminderLocal(
        editingTask.reminderAt ? toDatetimeLocalValue(editingTask.reminderAt.toDate()) : ''
      );
    } else if (prefill) {
      setTitle(prefill.title);
      setDescription(prefill.description);
      setPriority(prefill.priority);
      setCategory(prefill.category);
      setStatus(prefill.status);
      setIsImportant(prefill.isImportant);
      setDueDate(prefill.dueDate);
      setReminderLocal(toDatetimeLocalValue(prefill.reminderAt));
    } else {
      setTitle('');
      setDescription('');
      setPriority('medium');
      setCategory('work');
      setStatus('pending');
      setIsImportant(false);
      setDueDate('');
      setReminderLocal('');
    }
  }, [open, editingTask, prefill]);

  if (!open) return null;

  const setReminderPreset = (minutesFromNow: number) => {
    const next = new Date(Date.now() + minutesFromNow * 60_000);
    setReminderLocal(toDatetimeLocalValue(next));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }

    let parsedReminder: Date | null = null;
    if (reminderLocal) {
      const candidate = new Date(reminderLocal);
      if (Number.isNaN(candidate.getTime())) {
        setError('Please enter a valid reminder date and time.');
        return;
      }
      parsedReminder = candidate;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          title: title.trim(),
          description: description.trim(),
          priority,
          status,
          category,
          isImportant,
          dueDate,
          reminderAt: parsedReminder,
        },
        editingTask
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2
            id="task-modal-title"
            className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            {editingTask ? 'Edit Task & Reminder' : 'Create New Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="modal-task-title"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Title
              </label>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {title.length}/{TITLE_MAX}
              </span>
            </div>
            <input
              id="modal-task-title"
              type="text"
              required
              maxLength={TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to be accomplished?"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="modal-task-notes"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Notes
              </label>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {description.length}/{DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="modal-task-notes"
              rows={3}
              maxLength={DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context, checklist steps, or links..."
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Priority
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['high', 'medium', 'low'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                      priority === p
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {PRIORITY_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="modal-task-category"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Category
              </label>
              <select
                id="modal-task-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="modal-task-due"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Due Date
              </label>
              <input
                id="modal-task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Activity Importance
              </span>
              <button
                type="button"
                onClick={() => setIsImportant((v) => !v)}
                aria-pressed={isImportant}
                className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border transition-colors ${
                  isImportant
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Star className={`w-4 h-4 ${isImportant ? 'fill-current' : ''}`} />
                {isImportant ? 'Marked Important' : 'Mark Important'}
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="modal-task-reminder"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Scheduled Reminder
              </label>
              {reminderLocal && (
                <button
                  type="button"
                  onClick={() => setReminderLocal('')}
                  className="text-xs text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                >
                  Clear reminder
                </button>
              )}
            </div>
            <input
              id="modal-task-reminder"
              type="datetime-local"
              value={reminderLocal}
              onChange={(e) => setReminderLocal(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setReminderPreset(15)}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                In 15 min
              </button>
              <button
                type="button"
                onClick={() => setReminderPreset(60)}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                In 1 hour
              </button>
              <button
                type="button"
                onClick={() => setReminderPreset(180)}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                In 3 hours
              </button>
            </div>
          </div>

          {editingTask && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Status
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['pending', 'completed'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                      status === s
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
