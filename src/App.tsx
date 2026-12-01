import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Bell,
  CheckCircle2,
  Download,
  ListTodo,
  Menu,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProgressAnalytics } from './components/ProgressAnalytics';
import { QuickAddBar } from './components/QuickAddBar';
import { ReminderAlertBanner } from './components/ReminderAlertBanner';
import { Sidebar } from './components/Sidebar';
import { TaskModal } from './components/TaskModal';
import { TaskRow } from './components/TaskRow';
import { auth } from './lib/firebase';
import { CATEGORIES, getTodayIsoDate, sanitizeDisplayName } from './lib/validation';
import {
  clearCompletedTasks,
  createTask,
  deleteTask,
  ensureUserProfile,
  subscribeToUserTasks,
  toggleTaskImportant,
  toggleTaskStatus,
  updateTaskDetails,
  updateTaskReminder,
  updateUserPreferences,
} from './services/taskService';
import type {
  Priority,
  TaskCategory,
  TaskDraft,
  TaskFilterView,
  TaskItem,
  TaskSortOption,
  UserProfile,
} from './types/task';

const PRIORITY_WEIGHT: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function playSoftReminderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
  } catch {
    // Audio playback blocked by browser autoplay policy; ignore gracefully
  }
}

function WorkspaceApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('cadence-theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [activeView, setActiveView] = useState<TaskFilterView>('today');
  const [selectedCategory, setSelectedCategory] = useState<TaskCategory | 'all'>('all');
  const [selectedPriority, setSelectedPriority] = useState<Priority | 'all'>('all');
  const [sortBy, setSortBy] = useState<TaskSortOption>('priority');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [modalPrefill, setModalPrefill] = useState<TaskDraft | null>(null);
  const [confirmClearCompleted, setConfirmClearCompleted] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'denied'
  );

  const alertedTaskIdsRef = useRef<Set<string>>(new Set());

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      window.localStorage.setItem('cadence-theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('cadence-theme', 'light');
    }
  }, [isDark]);

  // Auth listener & Firestore subscription (only after auth & user profile ready)
  useEffect(() => {
    let unsubscribeTasks: (() => void) | null = null;
    let cancelled = false;

    const unsubscribeAuth = onAuthStateChanged(auth, async (nextUser) => {
      if (unsubscribeTasks) {
        unsubscribeTasks();
        unsubscribeTasks = null;
      }

      setUser(nextUser);
      setWorkspaceError(null);

      if (!nextUser) {
        setProfile(null);
        setTasks([]);
        setTasksLoading(false);
        setAuthLoading(false);
        return;
      }

      if (!nextUser.emailVerified) {
        setTasksLoading(false);
        setAuthLoading(false);
        setWorkspaceError(
          'Your account email must be verified before accessing private task storage.'
        );
        return;
      }

      setAuthLoading(false);
      setTasksLoading(true);

      try {
        const userProf = await ensureUserProfile(nextUser);
        if (cancelled) return;
        setProfile(userProf);
        if (userProf.themePreference) {
          setIsDark(userProf.themePreference === 'dark');
        }

        unsubscribeTasks = subscribeToUserTasks(
          nextUser.uid,
          (incomingTasks) => {
            setTasks(incomingTasks);
            setTasksLoading(false);
          },
          (err) => {
            setTasksLoading(false);
            setWorkspaceError(err.message);
          }
        );
      } catch (err) {
        if (cancelled) return;
        setTasksLoading(false);
        setWorkspaceError(err instanceof Error ? err.message : 'Unable to load workspace.');
      }
    });

    return () => {
      cancelled = true;
      unsubscribeAuth();
      if (unsubscribeTasks) unsubscribeTasks();
    };
  }, []);

  // 15-second ticker for real-time reminder alerts
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const dueReminders = useMemo(() => {
    return tasks.filter(
      (t) =>
        t.status === 'pending' &&
        t.reminderAt !== null &&
        !t.reminderDismissed &&
        t.reminderAt.toMillis() <= nowTick
    );
  }, [tasks, nowTick]);

  // Trigger chime & optional browser notification when a new reminder becomes due
  useEffect(() => {
    if (dueReminders.length === 0) return;
    let hasNewAlert = false;

    for (const task of dueReminders) {
      const alertKey = `${task.id}_${task.reminderAt?.toMillis() ?? 0}`;
      if (!alertedTaskIdsRef.current.has(alertKey)) {
        alertedTaskIdsRef.current.add(alertKey);
        hasNewAlert = true;

        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(`Reminder: ${task.title}`, {
              body: `${task.priority.toUpperCase()} priority · ${task.category}`,
            });
          } catch {
            // Notification API may be restricted in iframe sandboxes
          }
        }
      }
    }

    if (hasNewAlert && (profile?.soundAlertsEnabled ?? true)) {
      playSoftReminderChime();
    }
  }, [dueReminders, profile?.soundAlertsEnabled]);

  const todayIso = getTodayIsoDate();

  const counts = useMemo(() => {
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
        if (t.dueDate === todayIso || (t.dueDate && t.dueDate < todayIso)) {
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
  }, [tasks, todayIso]);

  const visibleTasks = useMemo(() => {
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
  }, [tasks, activeView, selectedCategory, selectedPriority, searchQuery, sortBy, todayIso]);

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (user && user.emailVerified) {
      void updateUserPreferences(user.uid, {
        themePreference: nextDark ? 'dark' : 'light',
      });
    }
  };

  const handleToggleSound = () => {
    if (!user) return;
    const nextSound = !(profile?.soundAlertsEnabled ?? true);
    setProfile((prev) => (prev ? { ...prev, soundAlertsEnabled: nextSound } : prev));
    void updateUserPreferences(user.uid, { soundAlertsEnabled: nextSound });
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore permission prompt errors inside embedded frames
    }
  };

  const handleCreateTask = async (draft: TaskDraft) => {
    if (!user) return;
    await createTask(user.uid, draft);
  };

  const handleSaveModal = async (draft: TaskDraft, existing: TaskItem | null) => {
    if (!user) return;
    if (existing) {
      await updateTaskDetails(user.uid, existing, draft);
    } else {
      await createTask(user.uid, draft);
    }
  };

  const handleToggleComplete = async (task: TaskItem) => {
    if (!user || task.status === 'archived') return;
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    await toggleTaskStatus(user.uid, task, nextStatus);
  };

  const handleArchive = async (task: TaskItem) => {
    if (!user || task.status !== 'completed') return;
    await toggleTaskStatus(user.uid, task, 'archived');
  };

  const handleSnoozeReminder = async (task: TaskItem, minutes: number) => {
    if (!user || task.status === 'archived') return;
    const nextDate = new Date(Date.now() + minutes * 60_000);
    await updateTaskReminder(user.uid, task, nextDate, false);
  };

  const handleDismissReminder = async (task: TaskItem) => {
    if (!user || task.status === 'archived') return;
    await updateTaskReminder(
      user.uid,
      task,
      task.reminderAt ? task.reminderAt.toDate() : null,
      true
    );
  };

  const handleExportCsv = () => {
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
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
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
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cadence-tasks-${todayIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Loading workspace...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate isDark={isDark} onToggleTheme={handleToggleTheme} />;
  }

  const displayName = sanitizeDisplayName(profile?.displayName ?? user.displayName);

  const viewTitles: Record<TaskFilterView, string> = {
    today: 'Today',
    upcoming: 'Upcoming & Reminders',
    important: 'Important Activities',
    all: 'All Pending Tasks',
    completed: 'Completed Tasks',
    archived: 'Archived Ledger',
  };

  const completedTasksList = tasks.filter((t) => t.status === 'completed');

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        user={user}
        displayName={displayName}
        activeView={activeView}
        onSelectView={setActiveView}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        selectedPriority={selectedPriority}
        onSelectPriority={setSelectedPriority}
        counts={counts}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        soundEnabled={profile?.soundAlertsEnabled ?? true}
        onToggleSound={handleToggleSound}
        onSignOut={() => void signOut(auth)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header: 3-zone contract */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {viewTitles[activeView]}
            </h1>
          </div>

          <div className="flex-1 max-w-md hidden sm:block">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks, notes, or categories..."
                aria-label="Search tasks"
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {typeof Notification !== 'undefined' && notifPermission === 'default' && (
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" />
                Enable Alerts
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalPrefill(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Task
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
          {workspaceError && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
            >
              {workspaceError}
            </div>
          )}

          {/* Live Due Reminder Alerts */}
          <ReminderAlertBanner
            dueReminders={dueReminders}
            onComplete={(t) => void handleToggleComplete(t)}
            onSnooze={(t, m) => void handleSnoozeReminder(t, m)}
            onDismiss={(t) => void handleDismissReminder(t)}
          />

          {/* Progress Analytics KPI Strip */}
          <ProgressAnalytics tasks={tasks} loading={tasksLoading} />

          {/* Mobile Search Input */}
          <div className="sm:hidden">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks..."
                aria-label="Search tasks"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Quick Add Entry (hidden on Completed/Archived views) */}
          {activeView !== 'completed' && activeView !== 'archived' && (
            <QuickAddBar
              defaultDueDate={activeView === 'today' ? todayIso : ''}
              defaultImportant={activeView === 'important'}
              defaultCategory={selectedCategory === 'all' ? 'work' : selectedCategory}
              defaultPriority={selectedPriority === 'all' ? 'medium' : selectedPriority}
              onCreateTask={handleCreateTask}
              onOpenDetailedModal={(prefill) => {
                setEditingTask(null);
                setModalPrefill(prefill);
                setModalOpen(true);
              }}
            />
          )}

          {/* Task Ledger Table / Container */}
          <section
            aria-label="Task list"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {viewTitles[activeView]}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {visibleTasks.length} {visibleTasks.length === 1 ? 'task' : 'tasks'}
                </span>
                {selectedPriority !== 'all' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{selectedPriority} priority</span>
                  </>
                )}
                {selectedCategory !== 'all' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{selectedCategory}</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>Sort</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as TaskSortOption)}
                    className="px-2 py-1 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-700 dark:text-slate-200 focus:outline-none"
                  >
                    <option value="priority">Priority</option>
                    <option value="dueDate">Due Date</option>
                    <option value="reminder">Reminder Time</option>
                    <option value="newest">Newest First</option>
                  </select>
                </label>

                {tasks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                )}

                {activeView === 'completed' && completedTasksList.length > 0 && (
                  confirmClearCompleted ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmClearCompleted(false);
                          void clearCompletedTasks(user.uid, completedTasksList);
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md whitespace-nowrap"
                      >
                        Confirm Clear ({completedTasksList.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearCompleted(false)}
                        className="px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearCompleted(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear Completed
                    </button>
                  )
                )}
              </div>
            </div>

            {tasksLoading ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="px-4 py-4 flex items-center gap-3 animate-pulse">
                    <div className="w-5 h-5 rounded-md bg-slate-200 dark:bg-slate-800 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
                      <div className="h-3 w-1/3 bg-slate-100 dark:bg-slate-800/70 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : visibleTasks.length === 0 ? (
              <div className="px-6 py-14 text-center max-w-md mx-auto">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-3">
                  {activeView === 'completed' ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <ListTodo className="w-5 h-5" />
                  )}
                </div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  {searchQuery
                    ? 'No matching tasks found'
                    : activeView === 'completed'
                    ? 'No completed tasks yet'
                    : activeView === 'archived'
                    ? 'No archived tasks'
                    : 'Your queue is clear'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                  {searchQuery
                    ? 'Try adjusting your search keywords or clearing active priority and category filters.'
                    : activeView === 'completed'
                    ? 'Completed tasks will appear here so you can review your progress or archive finished work.'
                    : activeView === 'archived'
                    ? 'Completed tasks that you archive are permanently locked here for your records.'
                    : 'Add a task above or schedule an important activity with a reminder to stay on track today.'}
                </p>
                {activeView !== 'completed' && activeView !== 'archived' && !searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTask(null);
                      setModalPrefill(null);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create First Task
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    onToggleComplete={(t) => void handleToggleComplete(t)}
                    onToggleImportant={(t) => void toggleTaskImportant(user.uid, t)}
                    onEdit={(t) => {
                      setEditingTask(t);
                      setModalPrefill(null);
                      setModalOpen(true);
                    }}
                    onArchive={(t) => void handleArchive(t)}
                    onDelete={(t) => void deleteTask(user.uid, t.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

      <TaskModal
        open={modalOpen}
        editingTask={editingTask}
        prefill={modalPrefill}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
          setModalPrefill(null);
        }}
        onSave={handleSaveModal}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
