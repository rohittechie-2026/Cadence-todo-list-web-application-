import assert from 'node:assert/strict';
import { Timestamp } from 'firebase/firestore';
import { verifyFirebaseConfig } from './lib/firebase';
import {
  getDueReminders,
  getNextReminderDelayMs,
} from './lib/reminderEngine';
import {
  buildTasksCsv,
  computeProgressStats,
  computeWorkspaceCounts,
  filterAndSortTasks,
} from './lib/taskSelectors';
import {
  addDaysIsoDate,
  formatDueDateLabel,
  generateSafeId,
  sanitizeDisplayName,
  toDatetimeLocalValue,
  validateAndNormalizeTaskDraft,
} from './lib/validation';
import type { TaskItem } from './types/task';

function makeTask(overrides: Partial<TaskItem>): TaskItem {
  const baseMs = new Date(2026, 10, 30, 10, 0, 0).getTime();
  return {
    id: generateSafeId('task'),
    userId: 'user_test_1',
    title: 'Sample task',
    description: '',
    priority: 'medium',
    status: 'pending',
    category: 'work',
    isImportant: false,
    dueDate: '2026-11-30',
    reminderAt: null,
    reminderDismissed: false,
    completedAt: null,
    createdAt: Timestamp.fromMillis(baseMs),
    updatedAt: Timestamp.fromMillis(baseMs),
    ...overrides,
  };
}

function runApplicationFeatureTests(): void {
  // 1. Verify Firebase Configuration
  const cfg = verifyFirebaseConfig();
  assert.equal(cfg.valid, true, `Firebase config issues: ${cfg.issues.join(', ')}`);
  assert.equal(cfg.projectId, 'spiritual-moon-4k58t');
  assert.equal(cfg.firestoreDatabaseId, 'ai-studio-8f68cc85-a9c3-4a88-8787-b45af046b5e0');

  // 2. Validation & Sanitization Synchronicity
  const safeId = generateSafeId('task');
  assert.match(safeId, /^[a-zA-Z0-9_-]+$/);
  assert.equal(sanitizeDisplayName('   '), 'Workspace User');
  assert.equal(sanitizeDisplayName('  Sai   Rohit  ').length, 9);

  const emptyDraft = validateAndNormalizeTaskDraft({
    title: '   ',
    description: '',
    priority: 'high',
    status: 'pending',
    category: 'work',
    isImportant: true,
    dueDate: '2026-11-30',
    reminderAt: null,
  });
  assert.equal(emptyDraft.valid, false);

  const longDraft = validateAndNormalizeTaskDraft({
    title: 'A'.repeat(200),
    description: 'B'.repeat(1200),
    priority: 'high',
    status: 'pending',
    category: 'finance',
    isImportant: true,
    dueDate: '2026-11-30',
    reminderAt: new Date(2026, 10, 30, 14, 30),
  });
  assert.equal(longDraft.valid, true);
  assert.equal(longDraft.normalized.title.length, 160);
  assert.equal(longDraft.normalized.description.length, 1000);

  const badDateDraft = validateAndNormalizeTaskDraft({
    title: 'Valid title',
    description: '',
    priority: 'low',
    status: 'pending',
    category: 'personal',
    isImportant: false,
    dueDate: '11/30/2026',
    reminderAt: null,
  });
  assert.equal(badDateDraft.valid, false);

  // 3. Date & Formatting Helpers
  const todayIso = '2026-11-30';
  assert.equal(addDaysIsoDate(todayIso, 1), '2026-12-01');
  assert.equal(addDaysIsoDate(todayIso, -1), '2026-11-29');
  assert.equal(formatDueDateLabel(todayIso, todayIso), 'Today');
  assert.equal(formatDueDateLabel('2026-12-01', todayIso), 'Tomorrow');
  assert.equal(formatDueDateLabel('2026-11-29', todayIso), 'Yesterday');
  assert.equal(formatDueDateLabel('', todayIso), 'No due date');
  assert.match(toDatetimeLocalValue(new Date(2026, 10, 30, 9, 5)), /^2026-11-30T09:05$/);

  // 4. Task Filtering, Priority Sorting & Search
  const nowMs = new Date(2026, 10, 30, 12, 0, 0).getTime();
  const tasks: TaskItem[] = [
    makeTask({
      id: 't1',
      title: 'Overdue tax filing',
      priority: 'low',
      dueDate: '2026-11-28',
      category: 'finance',
      isImportant: false,
      reminderAt: Timestamp.fromMillis(nowMs - 60_000),
      reminderDismissed: false,
    }),
    makeTask({
      id: 't2',
      title: 'Prepare sprint demo',
      priority: 'high',
      dueDate: todayIso,
      category: 'work',
      isImportant: true,
      reminderAt: Timestamp.fromMillis(nowMs + 1800_000),
      reminderDismissed: false,
    }),
    makeTask({
      id: 't3',
      title: 'Dentist appointment',
      priority: 'medium',
      dueDate: '2026-12-02',
      category: 'health',
      isImportant: false,
      reminderAt: Timestamp.fromMillis(nowMs + 7200_000),
      reminderDismissed: true,
    }),
    makeTask({
      id: 't4',
      title: 'Morning run',
      priority: 'medium',
      status: 'completed',
      category: 'health',
      dueDate: todayIso,
      completedAt: Timestamp.fromMillis(nowMs - 3600_000),
    }),
    makeTask({
      id: 't5',
      title: 'Old archived item',
      priority: 'low',
      status: 'archived',
      category: 'errands',
      dueDate: '2026-11-20',
      completedAt: Timestamp.fromMillis(nowMs - 5 * 86400_000),
    }),
  ];

  const counts = computeWorkspaceCounts(tasks, todayIso);
  assert.equal(counts.today, 2); // t1 overdue + t2 today
  assert.equal(counts.upcoming, 3); // t1 unacknowledged reminder + t2 active reminder + t3 future due
  assert.equal(counts.important, 1); // t2
  assert.equal(counts.all, 3); // t1, t2, t3
  assert.equal(counts.completed, 1); // t4
  assert.equal(counts.archived, 1); // t5

  const todaySortedByPriority = filterAndSortTasks(tasks, {
    activeView: 'today',
    selectedCategory: 'all',
    selectedPriority: 'all',
    searchQuery: '',
    sortBy: 'priority',
    todayIso,
  });
  assert.deepEqual(
    todaySortedByPriority.map((t) => t.id),
    ['t2', 't1']
  );

  const searchMatches = filterAndSortTasks(tasks, {
    activeView: 'all',
    selectedCategory: 'all',
    selectedPriority: 'all',
    searchQuery: 'dentist',
    sortBy: 'dueDate',
    todayIso,
  });
  assert.deepEqual(
    searchMatches.map((t) => t.id),
    ['t3']
  );

  // 5. Reminder Engine (Due, Precision Delay, Dismissed filtering)
  const due = getDueReminders(tasks, nowMs);
  assert.deepEqual(
    due.map((t) => t.id),
    ['t1']
  );
  const nextDelay = getNextReminderDelayMs(tasks, nowMs);
  assert.equal(nextDelay, 1800_000 + 50); // t2 reminder is next active future reminder

  // 6. Progress Analytics
  const stats = computeProgressStats(tasks, todayIso, nowMs);
  assert.equal(stats.pendingCount, 3);
  assert.equal(stats.highPendingCount, 1);
  assert.equal(stats.completedCount, 2); // t4 + t5
  assert.equal(stats.completedTodayCount, 1); // t4
  assert.equal(stats.overdueCount, 1); // t1
  assert.equal(stats.dueTodayCount, 1); // t2
  assert.equal(stats.activeRemindersCount, 1); // t2
  assert.equal(stats.completionRate, 40); // 2/5
  assert.equal(stats.sevenDayTrend.length, 7);
  assert.equal(stats.sevenDayTrend[6].count, 1);

  // 7. CSV Export & Formula Injection Guard
  const csv = buildTasksCsv([
    makeTask({ title: '=SUM(A1:A2)', description: 'Check "quotes", ok' }),
  ]);
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'), 'CSV must neutralize formula injection');
  assert.ok(csv.includes('"Check ""quotes"", ok"'), 'CSV must escape double quotes');
}

runApplicationFeatureTests();
console.log('All application feature tests passed.');
process.exit(0);
