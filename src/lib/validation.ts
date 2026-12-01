import blueprint from '../../firebase-blueprint.json';
import type { Priority, TaskCategory, TaskDraft, TaskStatus } from '../types/task';

const taskProps = blueprint.entities.Task.properties;
const userProps = blueprint.entities.UserProfile.properties;

export const TITLE_MIN = taskProps.title.minLength ?? 1;
export const TITLE_MAX = taskProps.title.maxLength ?? 160;
export const DESCRIPTION_MAX = taskProps.description.maxLength ?? 1000;
export const DISPLAY_NAME_MAX = userProps.displayName.maxLength ?? 100;

export const VALID_ID_REGEX = new RegExp(taskProps.id.pattern ?? '^[a-zA-Z0-9_-]+$');
export const DUE_DATE_REGEX = new RegExp(
  taskProps.dueDate.pattern ?? '^(|[0-9]{4}-[0-9]{2}-[0-9]{2})$'
);

export const PRIORITIES: readonly Priority[] = ['high', 'medium', 'low'];
export const STATUSES: readonly TaskStatus[] = ['pending', 'completed', 'archived'];
export const CATEGORIES: readonly TaskCategory[] = [
  'work',
  'personal',
  'health',
  'finance',
  'errands',
];

export const CATEGORY_LABELS: Record<TaskCategory, string> = {
  work: 'Work',
  personal: 'Personal',
  health: 'Health',
  finance: 'Finance',
  errands: 'Errands',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export function generateSafeId(prefix = 'task'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${safePrefix}_${randomPart}`.slice(0, 64);
}

export function sanitizeDisplayName(name: string | null | undefined): string {
  const cleaned = (name ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Workspace User';
  return cleaned.slice(0, DISPLAY_NAME_MAX);
}

export function validateAndNormalizeTaskDraft(draft: TaskDraft): {
  valid: boolean;
  error?: string;
  normalized: {
    title: string;
    description: string;
    priority: Priority;
    status: TaskStatus;
    category: TaskCategory;
    isImportant: boolean;
    dueDate: string;
    reminderAt: Date | null;
  };
} {
  const title = draft.title.trim().slice(0, TITLE_MAX);
  const description = draft.description.trim().slice(0, DESCRIPTION_MAX);
  const dueDate = draft.dueDate.trim();

  if (title.length < TITLE_MIN) {
    return {
      valid: false,
      error: 'Please enter a task title.',
      normalized: {
        title,
        description,
        priority: draft.priority,
        status: draft.status,
        category: draft.category,
        isImportant: Boolean(draft.isImportant),
        dueDate,
        reminderAt: draft.reminderAt,
      },
    };
  }

  if (!DUE_DATE_REGEX.test(dueDate)) {
    return {
      valid: false,
      error: 'Due date must be formatted as YYYY-MM-DD.',
      normalized: {
        title,
        description,
        priority: draft.priority,
        status: draft.status,
        category: draft.category,
        isImportant: Boolean(draft.isImportant),
        dueDate: '',
        reminderAt: draft.reminderAt,
      },
    };
  }

  const priority: Priority = PRIORITIES.includes(draft.priority) ? draft.priority : 'medium';
  const status: TaskStatus = STATUSES.includes(draft.status) ? draft.status : 'pending';
  const category: TaskCategory = CATEGORIES.includes(draft.category) ? draft.category : 'personal';

  const reminderAt =
    draft.reminderAt && !Number.isNaN(draft.reminderAt.getTime()) ? draft.reminderAt : null;

  return {
    valid: true,
    normalized: {
      title,
      description,
      priority,
      status,
      category,
      isImportant: Boolean(draft.isImportant),
      dueDate,
      reminderAt,
    },
  };
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const date = new Date(y, m - 1, d + deltaDays);
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatDueDateLabel(dueDate: string, todayIso: string): string {
  if (!dueDate) return 'No due date';
  if (dueDate === todayIso) return 'Today';
  const tomorrowIso = addDaysIsoDate(todayIso, 1);
  if (dueDate === tomorrowIso) return 'Tomorrow';
  const yesterdayIso = addDaysIsoDate(todayIso, -1);
  if (dueDate === yesterdayIso) return 'Yesterday';

  const [y, m, d] = dueDate.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: parsed.getFullYear() !== Number(todayIso.slice(0, 4)) ? 'numeric' : undefined,
  });
}

export function toDatetimeLocalValue(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}
