// Cadence Service Worker for reliable reminder notifications and window focus

const pendingTimers = new Map();

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function clearAllScheduledTimers() {
  for (const timerId of pendingTimers.values()) {
    clearTimeout(timerId);
  }
  pendingTimers.clear();
}

function showTaskNotification(item) {
  if (!self.registration || Notification.permission !== 'granted') {
    return Promise.resolve();
  }
  const priorityLabel = item.priority ? `${item.priority.toUpperCase()} priority` : 'Task reminder';
  const categoryLabel = item.category ? ` · ${item.category}` : '';
  return self.registration.showNotification(`Reminder: ${item.title}`, {
    body: `${priorityLabel}${categoryLabel}`,
    tag: `cadence-reminder-${item.id}`,
    renotify: true,
    requireInteraction: item.priority === 'high',
    data: { taskId: item.id, url: '/' },
  });
}

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;

  if (payload.type === 'SHOW_REMINDER' && payload.task) {
    event.waitUntil(showTaskNotification(payload.task));
    return;
  }

  if (payload.type === 'SYNC_REMINDERS' && Array.isArray(payload.reminders)) {
    clearAllScheduledTimers();
    const now = Date.now();
    // Schedule timers for upcoming reminders within the next 6 hours while worker stays active
    const maxHorizonMs = 6 * 60 * 60 * 1000;
    for (const item of payload.reminders) {
      if (!item || typeof item.id !== 'string' || typeof item.reminderMs !== 'number') continue;
      const delay = item.reminderMs - now;
      if (delay > 0 && delay <= maxHorizonMs) {
        const timerId = setTimeout(() => {
          pendingTimers.delete(item.id);
          void showTaskNotification(item);
        }, delay);
        pendingTimers.set(item.id, timerId);
      }
    }
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});
