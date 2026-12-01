import type { TaskItem } from '../types/task';

const STORAGE_KEY = 'cadence-alerted-reminders';
const MAX_TIMEOUT_MS = 2_147_483_647;

let sharedAudioCtx: AudioContext | null = null;
let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerReminderServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => reg)
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export function playSoftReminderChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    const ctx = sharedAudioCtx;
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
    // Audio playback may be blocked prior to user gesture; ignore gracefully
  }
}

export function getAlertedReminderKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // Ignore malformed storage
  }
  return new Set();
}

export function saveAlertedReminderKeys(keys: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = Array.from(keys).slice(-200);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function getDueReminders(tasks: TaskItem[], nowMs: number): TaskItem[] {
  return tasks.filter(
    (t) =>
      t.status === 'pending' &&
      t.reminderAt !== null &&
      !t.reminderDismissed &&
      t.reminderAt.toMillis() <= nowMs
  );
}

export function getNextReminderDelayMs(tasks: TaskItem[], nowMs: number): number | null {
  let minDelay = Number.POSITIVE_INFINITY;
  for (const task of tasks) {
    if (task.status !== 'pending' || !task.reminderAt || task.reminderDismissed) continue;
    const ms = task.reminderAt.toMillis();
    if (ms > nowMs) {
      const delay = ms - nowMs;
      if (delay < minDelay) {
        minDelay = delay;
      }
    }
  }
  if (!Number.isFinite(minDelay)) return null;
  return Math.min(Math.max(100, minDelay + 50), MAX_TIMEOUT_MS);
}

export async function syncRemindersWithServiceWorker(tasks: TaskItem[]): Promise<void> {
  const reg = await registerReminderServiceWorker();
  const target = reg?.active ?? navigator.serviceWorker?.controller;
  if (!target) return;

  const upcoming = tasks
    .filter((t) => t.status === 'pending' && t.reminderAt !== null && !t.reminderDismissed)
    .map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      category: t.category,
      reminderMs: t.reminderAt!.toMillis(),
    }));

  target.postMessage({
    type: 'SYNC_REMINDERS',
    reminders: upcoming,
  });
}

export async function deliverReminderNotification(task: TaskItem): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return;
  }

  try {
    const reg = await registerReminderServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(`Reminder: ${task.title}`, {
        body: `${task.priority.toUpperCase()} priority · ${task.category}`,
        tag: `cadence-reminder-${task.id}`,
        requireInteraction: task.priority === 'high',
        data: { taskId: task.id, url: '/' },
      });
      return;
    }
  } catch {
    // Fallback to window Notification below
  }

  try {
    new Notification(`Reminder: ${task.title}`, {
      body: `${task.priority.toUpperCase()} priority · ${task.category}`,
      tag: `cadence-reminder-${task.id}`,
    });
  } catch {
    // Notification API may be restricted in iframe sandboxes
  }
}
