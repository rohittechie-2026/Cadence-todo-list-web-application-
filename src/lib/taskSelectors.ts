import { addDaysIsoDate, CATEGORIES } from './validation';
import type {
  Priority,
  TaskCategory,
  TaskFilterView,
  TaskItem,
  TaskSortOption,
} from '../types/task';

export const PRIORITY_WEIGHT: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export interface WorkspaceCounts {
  today: number;
  upcoming: number;
  important: number;
  all: number;
  completed: number;
  archived: number;
  byCategory: Record<TaskCategory, number>;
}

export function computeWorkspaceCounts(tasks: TaskItem[], todayIso: string): WorkspaceCounts {
  const byCategory: Record<TaskCategory, number> = {
    work: 0,
    personal: 0,
    health: 0,
    finance: 0,
    errands: 0,
  };

  let today = 0;
  let upcoming = 0;
  let important = 0;
  let all = 0;
  let completed = 0;
  let archived = 0;

  for (const t of tasks) {
    if (t.status === 'pending') {
      all += 1;
      if (CATEGORIES.includes(t.category)) {
        byCategory[t.category] += 1;
      }
      if (t.isImportant) important += 1;
      if ((t.dueDate && t.dueDate <= todayIso) || (!t.dueDate && t.isImportant)) {
        today += 1;
      }
      if ((t.dueDate && t.dueDate > todayIso) || (t.reminderAt && !t.reminderDismissed)) {
        upcoming += 1;
      }
    } else if (t.status === 'completed') {
      completed += 1;
    } else if (t.status === 'archived') {
      archived += 1;
    }
  }

  return { today, upcoming, important, all, completed, archived, byCategory };
}

export function filterAndSortTasks(
  tasks: TaskItem[],
  options: {
    activeView: TaskFilterView;
    selectedCategory: TaskCategory | 'all';
    selectedPriority: Priority | 'all';
    searchQuery: string;
    sortBy: TaskSortOption;
    todayIso: string;
  }
): TaskItem[] {
  const { activeView, selectedCategory, selectedPriority, searchQuery, sortBy, todayIso } =
    options;
  const q = searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((t) => {
    if (activeView === 'today') {
      if (t.status !== 'pending') return false;
      const isTodayOrOverdue = Boolean(t.dueDate) && t.dueDate <= todayIso;
      const isUnscheduledImportant = !t.dueDate && t.isImportant;
      if (!isTodayOrOverdue && !isUnscheduledImportant) return false;
    } else if (activeView === 'upcoming') {
      if (t.status !== 'pending') return false;
      const hasFutureDue = Boolean(t.dueDate) && t.dueDate > todayIso;
      const hasActiveReminder = Boolean(t.reminderAt) && !t.reminderDismissed;
      if (!hasFutureDue && !hasActiveReminder) return false;
    } else if (activeView === 'important') {
      if (t.status !== 'pending' || !t.isImportant) return false;
    } else if (activeView === 'all') {
      if (t.status !== 'pending') return false;
    } else if (activeView === 'completed') {
      if (t.status !== 'completed') return false;
    } else if (activeView === 'archived') {
      if (t.status !== 'archived') return false;
    }

    if (selectedCategory !== 'all' && t.category !== selectedCategory) return false;
    if (selectedPriority !== 'all' && t.priority !== selectedPriority) return false;

    if (q) {
      const hay = `${t.title} ${t.description} ${t.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'priority') {
      const diff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (diff !== 0) return diff;
      if (a.isImportant !== b.isImportant) return a.isImportant ? -1 : 1;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
    } else if (sortBy === 'dueDate') {
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
    } else if (sortBy === 'reminder') {
      const aRem = a.reminderAt ? a.reminderAt.toMillis() : Number.MAX_SAFE_INTEGER;
      const bRem = b.reminderAt ? b.reminderAt.toMillis() : Number.MAX_SAFE_INTEGER;
      if (aRem !== bRem) return aRem - bRem;
    }

    const aCreated = a.createdAt ? a.createdAt.toMillis() : 0;
    const bCreated = b.createdAt ? b.createdAt.toMillis() : 0;
    return bCreated - aCreated;
  });
}

export interface ProgressStats {
  pendingCount: number;
  highPendingCount: number;
  completedCount: number;
  completedTodayCount: number;
  overdueCount: number;
  dueTodayCount: number;
  activeRemindersCount: number;
  totalCount: number;
  completionRate: number;
  sevenDayTrend: Array<{ iso: string; label: string; count: number }>;
}

export function computeProgressStats(
  tasks: TaskItem[],
  todayIso: string,
  nowMs: number
): ProgressStats {
  const activeTasks = tasks.filter((t) => t.status !== 'archived');
  const pendingTasks = activeTasks.filter((t) => t.status === 'pending');
  const completedTasks = tasks.filter((t) => t.status === 'completed' || t.status === 'archived');

  const highPendingCount = pendingTasks.filter((t) => t.priority === 'high').length;
  const overdueCount = pendingTasks.filter((t) => t.dueDate && t.dueDate < todayIso).length;
  const dueTodayCount = pendingTasks.filter((t) => t.dueDate === todayIso).length;
  const activeRemindersCount = pendingTasks.filter(
    (t) => t.reminderAt && t.reminderAt.toMillis() >= nowMs && !t.reminderDismissed
  ).length;

  const toLocalIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;

  const completedTodayCount = completedTasks.filter((t) => {
    if (!t.completedAt) return false;
    return toLocalIso(t.completedAt.toDate()) === todayIso;
  }).length;

  const totalCount = tasks.length;
  const completionRate =
    totalCount > 0 ? Math.round((completedTasks.length / totalCount) * 100) : 0;

  const sevenDayTrend = Array.from({ length: 7 }, (_, idx) => {
    const iso = addDaysIsoDate(todayIso, idx - 6);
    const [y, m, d] = iso.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const label = dateObj.toLocaleDateString(undefined, { weekday: 'short' });
    const count = completedTasks.filter((t) => {
      if (!t.completedAt) return false;
      return toLocalIso(t.completedAt.toDate()) === iso;
    }).length;
    return { iso, label, count };
  });

  return {
    pendingCount: pendingTasks.length,
    highPendingCount,
    completedCount: completedTasks.length,
    completedTodayCount,
    overdueCount,
    dueTodayCount,
    activeRemindersCount,
    totalCount,
    completionRate,
    sevenDayTrend,
  };
}

export function buildTasksCsv(tasks: TaskItem[]): string {
  const header = [
    'Title',
    'Status',
    'Priority',
    'Category',
    'Important',
    'Due Date',
    'Reminder',
    'Notes',
  ];
  const escapeCell = (val: string) => {
    const safe = /^[=+\-@]/.test(val) ? `'${val}` : val;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = tasks.map((t) => [
    escapeCell(t.title),
    escapeCell(t.status),
    escapeCell(t.priority),
    escapeCell(t.category),
    t.isImportant ? 'Yes' : 'No',
    escapeCell(t.dueDate),
    escapeCell(t.reminderAt ? t.reminderAt.toDate().toISOString() : ''),
    escapeCell(t.description),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
