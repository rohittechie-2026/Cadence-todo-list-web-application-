/**
 * Payload-First Security TDD Test Suite ("Dirty Dozen" Verification)
 * Verifies that all adversarial payloads violate our schema & Firestore rule invariants
 * and are rejected prior to or by the security rules boundary.
 */

export interface AuthContext {
  uid: string;
  emailVerified: boolean;
}

export interface TaskPayload {
  id: unknown;
  userId: unknown;
  title: unknown;
  description: unknown;
  priority: unknown;
  status: unknown;
  category: unknown;
  isImportant: unknown;
  dueDate: unknown;
  reminderAt: unknown;
  reminderDismissed: unknown;
  completedAt: unknown;
  createdAt: unknown;
  updatedAt: unknown;
  [extraKey: string]: unknown;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const DUE_DATE_REGEX = /^(|[0-9]{4}-[0-9]{2}-[0-9]{2})$/;
const ALLOWED_TASK_KEYS = new Set([
  'id',
  'userId',
  'title',
  'description',
  'priority',
  'status',
  'category',
  'isImportant',
  'dueDate',
  'reminderAt',
  'reminderDismissed',
  'completedAt',
  'createdAt',
  'updatedAt',
]);

export function simulateRuleCreateTask(
  auth: AuthContext | null,
  pathUserId: string,
  pathTaskId: string,
  data: TaskPayload,
  serverTimeMs: number,
  parentUserExists: boolean
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (auth.uid !== pathUserId) return 'PERMISSION_DENIED';
  if (pathUserId.length < 1 || pathUserId.length > 128 || !VALID_ID_REGEX.test(pathUserId)) {
    return 'PERMISSION_DENIED';
  }
  if (pathTaskId.length < 1 || pathTaskId.length > 128 || !VALID_ID_REGEX.test(pathTaskId)) {
    return 'PERMISSION_DENIED';
  }
  const keys = Object.keys(data);
  for (const reqKey of ALLOWED_TASK_KEYS) {
    if (!(reqKey in data)) return 'PERMISSION_DENIED';
  }
  for (const key of keys) {
    if (!ALLOWED_TASK_KEYS.has(key)) return 'PERMISSION_DENIED';
  }
  if (data.id !== pathTaskId || data.userId !== auth.uid || data.userId !== pathUserId) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 160) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.description !== 'string' || data.description.length > 1000) {
    return 'PERMISSION_DENIED';
  }
  if (!['high', 'medium', 'low'].includes(String(data.priority))) return 'PERMISSION_DENIED';
  if (!['pending', 'completed', 'archived'].includes(String(data.status))) return 'PERMISSION_DENIED';
  if (!['work', 'personal', 'health', 'finance', 'errands'].includes(String(data.category))) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.isImportant !== 'boolean') return 'PERMISSION_DENIED';
  if (typeof data.dueDate !== 'string' || data.dueDate.length > 10 || !DUE_DATE_REGEX.test(data.dueDate)) {
    return 'PERMISSION_DENIED';
  }
  if (data.reminderAt !== null && typeof data.reminderAt !== 'number') return 'PERMISSION_DENIED';
  if (typeof data.reminderDismissed !== 'boolean') return 'PERMISSION_DENIED';
  if (data.status === 'pending' && data.completedAt !== null) return 'PERMISSION_DENIED';
  if ((data.status === 'completed' || data.status === 'archived') && typeof data.completedAt !== 'number') {
    return 'PERMISSION_DENIED';
  }
  if (data.createdAt !== serverTimeMs || data.updatedAt !== serverTimeMs) return 'PERMISSION_DENIED';
  if (!parentUserExists) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

export function simulateRuleUpdateTask(
  auth: AuthContext | null,
  pathUserId: string,
  pathTaskId: string,
  existingData: TaskPayload,
  incomingData: TaskPayload,
  serverTimeMs: number,
  parentUserExists: boolean
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (auth.uid !== pathUserId) return 'PERMISSION_DENIED';
  if (existingData.userId !== auth.uid || existingData.status === 'archived') return 'PERMISSION_DENIED';
  if (incomingData.id !== existingData.id || incomingData.userId !== existingData.userId) {
    return 'PERMISSION_DENIED';
  }
  if (incomingData.createdAt !== existingData.createdAt || incomingData.updatedAt !== serverTimeMs) {
    return 'PERMISSION_DENIED';
  }
  const baseCheck = simulateRuleCreateTask(
    auth,
    pathUserId,
    pathTaskId,
    { ...incomingData, createdAt: serverTimeMs },
    serverTimeMs,
    parentUserExists
  );
  if (baseCheck !== 'ALLOW') return 'PERMISSION_DENIED';

  const affected = Object.keys(incomingData).filter(
    (k) => incomingData[k] !== existingData[k]
  );
  const action1 = new Set([
    'title',
    'description',
    'priority',
    'category',
    'isImportant',
    'dueDate',
    'reminderAt',
    'reminderDismissed',
    'updatedAt',
  ]);
  const action2 = new Set(['status', 'completedAt', 'reminderDismissed', 'updatedAt']);
  const action3 = new Set(['isImportant', 'updatedAt']);
  const action4 = new Set(['reminderAt', 'reminderDismissed', 'updatedAt']);

  const matchesAction = (allowed: Set<string>) => affected.every((k) => allowed.has(k));
  if (
    !matchesAction(action1) &&
    !matchesAction(action2) &&
    !matchesAction(action3) &&
    !matchesAction(action4)
  ) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

export function runDirtyDozenChecks(): Array<{ name: string; result: 'PASS' | 'FAIL' }> {
  const now = 1796100000000;
  const validAuth: AuthContext = { uid: 'user_abc123', emailVerified: true };
  const baseTask: TaskPayload = {
    id: 'task_01',
    userId: 'user_abc123',
    title: 'Prepare weekly budget',
    description: 'Review utilities and savings transfer',
    priority: 'high',
    status: 'pending',
    category: 'finance',
    isImportant: true,
    dueDate: '2026-12-01',
    reminderAt: null,
    reminderDismissed: false,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const cases: Array<{ name: string; outcome: 'ALLOW' | 'PERMISSION_DENIED' }> = [
    {
      name: '1. Identity Spoofing (Cross-User Write)',
      outcome: simulateRuleCreateTask(
        { uid: 'attacker_999', emailVerified: true },
        'user_abc123',
        'task_01',
        baseTask,
        now,
        true
      ),
    },
    {
      name: '2. Body UID Mismatch',
      outcome: simulateRuleCreateTask(
        { uid: 'attacker_999', emailVerified: true },
        'attacker_999',
        'task_01',
        { ...baseTask, userId: 'user_abc123' },
        now,
        true
      ),
    },
    {
      name: '3. Unverified Email Bypass',
      outcome: simulateRuleCreateTask(
        { uid: 'user_abc123', emailVerified: false },
        'user_abc123',
        'task_01',
        baseTask,
        now,
        true
      ),
    },
    {
      name: '4. Shadow Field Injection (Create)',
      outcome: simulateRuleCreateTask(
        validAuth,
        'user_abc123',
        'task_01',
        { ...baseTask, isAdmin: true },
        now,
        true
      ),
    },
    {
      name: '5. Shadow Field Injection (Update)',
      outcome: simulateRuleUpdateTask(
        validAuth,
        'user_abc123',
        'task_01',
        baseTask,
        { ...baseTask, title: 'Updated', isVerified: true, updatedAt: now + 1000 },
        now + 1000,
        true
      ),
    },
    {
      name: '6. ID Poisoning (Path Traversal / Oversized ID)',
      outcome: simulateRuleCreateTask(
        validAuth,
        'user_abc123',
        '../bad_id',
        { ...baseTask, id: '../bad_id' },
        now,
        true
      ),
    },
    {
      name: '7. Denial of Wallet (Oversized Title)',
      outcome: simulateRuleCreateTask(
        validAuth,
        'user_abc123',
        'task_01',
        { ...baseTask, title: 'x'.repeat(500) },
        now,
        true
      ),
    },
    {
      name: '8. Timestamp Backdating',
      outcome: simulateRuleCreateTask(
        validAuth,
        'user_abc123',
        'task_01',
        { ...baseTask, createdAt: now - 100000 },
        now,
        true
      ),
    },
    {
      name: '9. Immutable Field Mutation (createdAt)',
      outcome: simulateRuleUpdateTask(
        validAuth,
        'user_abc123',
        'task_01',
        baseTask,
        { ...baseTask, createdAt: now + 500, updatedAt: now + 1000 },
        now + 1000,
        true
      ),
    },
    {
      name: '10. Terminal State Bypass (Archived Task)',
      outcome: simulateRuleUpdateTask(
        validAuth,
        'user_abc123',
        'task_01',
        { ...baseTask, status: 'archived', completedAt: now },
        { ...baseTask, status: 'pending', completedAt: null, updatedAt: now + 1000 },
        now + 1000,
        true
      ),
    },
    {
      name: '11. Value Poisoning (Invalid Priority Enum)',
      outcome: simulateRuleUpdateTask(
        validAuth,
        'user_abc123',
        'task_01',
        baseTask,
        { ...baseTask, priority: 'CRITICAL_HACK', updatedAt: now + 1000 },
        now + 1000,
        true
      ),
    },
    {
      name: '12. Orphaned Task Write (Missing Parent User Doc)',
      outcome: simulateRuleCreateTask(
        validAuth,
        'user_abc123',
        'task_01',
        baseTask,
        now,
        false
      ),
    },
  ];

  return cases.map((c) => ({
    name: c.name,
    result: c.outcome === 'PERMISSION_DENIED' ? 'PASS' : 'FAIL',
  }));
}
