import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  generateSafeId,
  sanitizeDisplayName,
  validateAndNormalizeTaskDraft,
  VALID_ID_REGEX,
} from '../lib/validation';
import type { TaskDraft, TaskItem, TaskStatus, ThemePreference, UserProfile } from '../types/task';

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;

    const initialProfile = {
      uid: user.uid,
      displayName: sanitizeDisplayName(user.displayName),
      themePreference: (prefersDark ? 'dark' : 'light') as ThemePreference,
      soundAlertsEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, initialProfile);
    const createdSnap = await getDoc(ref);
    return (createdSnap.data() as UserProfile) ?? {
      uid: user.uid,
      displayName: initialProfile.displayName,
      themePreference: initialProfile.themePreference,
      soundAlertsEnabled: true,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'themePreference' | 'soundAlertsEnabled'>>
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.displayName === 'string') {
    payload.displayName = sanitizeDisplayName(updates.displayName);
  }
  if (updates.themePreference === 'light' || updates.themePreference === 'dark') {
    payload.themePreference = updates.themePreference;
  }
  if (typeof updates.soundAlertsEnabled === 'boolean') {
    payload.soundAlertsEnabled = updates.soundAlertsEnabled;
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToUserTasks(
  uid: string,
  onTasks: (tasks: TaskItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/tasks`;
  const q = query(collection(db, 'users', uid, 'tasks'), where('userId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TaskItem[] = snapshot.docs.map((docSnap) => docSnap.data() as TaskItem);
      onTasks(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createTask(uid: string, draft: TaskDraft): Promise<string> {
  if (!VALID_ID_REGEX.test(uid)) {
    throw new Error('Invalid user identifier.');
  }

  const check = validateAndNormalizeTaskDraft(draft);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid task input.');
  }

  const taskId = generateSafeId('task');
  const path = `users/${uid}/tasks/${taskId}`;
  const ref = doc(db, 'users', uid, 'tasks', taskId);

  const { title, description, priority, status, category, isImportant, dueDate, reminderAt } =
    check.normalized;

  const isDone = status === 'completed' || status === 'archived';

  try {
    await setDoc(ref, {
      id: taskId,
      userId: uid,
      title,
      description,
      priority,
      status,
      category,
      isImportant,
      dueDate,
      reminderAt: reminderAt ? Timestamp.fromDate(reminderAt) : null,
      reminderDismissed: isDone,
      completedAt: isDone ? serverTimestamp() : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskDetails(
  uid: string,
  existingTask: TaskItem,
  draft: TaskDraft
): Promise<void> {
  if (existingTask.status === 'archived') {
    throw new Error('Archived tasks are locked and cannot be edited.');
  }

  const check = validateAndNormalizeTaskDraft(draft);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid task details.');
  }

  const path = `users/${uid}/tasks/${existingTask.id}`;
  const ref = doc(db, 'users', uid, 'tasks', existingTask.id);
  const { title, description, priority, status, category, isImportant, dueDate, reminderAt } =
    check.normalized;

  const prevReminderMs = existingTask.reminderAt ? existingTask.reminderAt.toMillis() : null;
  const nextReminderMs = reminderAt ? reminderAt.getTime() : null;
  const reminderChanged = prevReminderMs !== nextReminderMs;

  let completedAtValue: ReturnType<typeof serverTimestamp> | Timestamp | null = existingTask.completedAt;
  if (status === 'pending') {
    completedAtValue = null;
  } else if (existingTask.status === 'pending') {
    completedAtValue = serverTimestamp();
  } else if (!completedAtValue) {
    completedAtValue = serverTimestamp();
  }

  try {
    await updateDoc(ref, {
      title,
      description,
      priority,
      status,
      completedAt: completedAtValue,
      category,
      isImportant,
      dueDate,
      reminderAt: reminderAt ? Timestamp.fromDate(reminderAt) : null,
      reminderDismissed: status !== 'pending' ? true : reminderChanged ? false : existingTask.reminderDismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTaskStatus(
  uid: string,
  task: TaskItem,
  nextStatus: TaskStatus
): Promise<void> {
  if (task.status === 'archived') {
    throw new Error('Archived tasks are permanently locked.');
  }

  const path = `users/${uid}/tasks/${task.id}`;
  const ref = doc(db, 'users', uid, 'tasks', task.id);

  let completedAtValue: ReturnType<typeof serverTimestamp> | Timestamp | null = null;
  if (nextStatus === 'completed') {
    completedAtValue = serverTimestamp();
  } else if (nextStatus === 'archived') {
    completedAtValue = task.completedAt ?? serverTimestamp();
  }

  try {
    await updateDoc(ref, {
      status: nextStatus,
      completedAt: completedAtValue,
      reminderDismissed: nextStatus !== 'pending' ? true : task.reminderDismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTaskImportant(
  uid: string,
  task: TaskItem
): Promise<void> {
  if (task.status === 'archived') {
    throw new Error('Archived tasks are permanently locked.');
  }

  const path = `users/${uid}/tasks/${task.id}`;
  const ref = doc(db, 'users', uid, 'tasks', task.id);

  try {
    await updateDoc(ref, {
      isImportant: !task.isImportant,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskReminder(
  uid: string,
  task: TaskItem,
  reminderAt: Date | null,
  reminderDismissed: boolean
): Promise<void> {
  if (task.status === 'archived') {
    throw new Error('Archived tasks are permanently locked.');
  }

  const path = `users/${uid}/tasks/${task.id}`;
  const ref = doc(db, 'users', uid, 'tasks', task.id);

  try {
    await updateDoc(ref, {
      reminderAt: reminderAt ? Timestamp.fromDate(reminderAt) : null,
      reminderDismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  const ref = doc(db, 'users', uid, 'tasks', taskId);

  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCompletedTasks(uid: string, completedTasks: TaskItem[]): Promise<void> {
  if (completedTasks.length === 0) return;
  const path = `users/${uid}/tasks`;

  try {
    const chunkSize = 400;
    for (let i = 0; i < completedTasks.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = completedTasks.slice(i, i + chunkSize);
      for (const task of chunk) {
        batch.delete(doc(db, 'users', uid, 'tasks', task.id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
