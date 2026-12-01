import type { Timestamp } from 'firebase/firestore';

export type Priority = 'high' | 'medium' | 'low';
export type TaskStatus = 'pending' | 'completed' | 'archived';
export type TaskCategory = 'work' | 'personal' | 'health' | 'finance' | 'errands';
export type ThemePreference = 'light' | 'dark';

export type TaskFilterView =
  | 'today'
  | 'upcoming'
  | 'important'
  | 'all'
  | 'completed'
  | 'archived';

export type TaskSortOption =
  | 'priority'
  | 'dueDate'
  | 'reminder'
  | 'newest';

export interface UserProfile {
  uid: string;
  displayName: string;
  themePreference: ThemePreference;
  soundAlertsEnabled: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface TaskItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  category: TaskCategory;
  isImportant: boolean;
  dueDate: string;
  reminderAt: Timestamp | null;
  reminderDismissed: boolean;
  completedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface TaskDraft {
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  category: TaskCategory;
  isImportant: boolean;
  dueDate: string;
  reminderAt: Date | null;
}
