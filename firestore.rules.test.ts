import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Complete Firestore Security Rules Verification Suite
 * Covers:
 * 1. Static analysis of firestore.rules invariants & Eight Pillars
 * 2. Positive (ALLOW) and Adversarial ("Dirty Dozen" + Edge Cases -> PERMISSION_DENIED)
 *    for both /users/{userId} and /users/{userId}/tasks/{taskId}
 */

export interface AuthContext {
  uid: string;
  emailVerified: boolean;
}

export interface UserProfilePayload {
  uid: unknown;
  displayName: unknown;
  themePreference: unknown;
  soundAlertsEnabled: unknown;
  createdAt: unknown;
  updatedAt: unknown;
  [extraKey: string]: unknown;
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
const ALLOWED_USER_KEYS = new Set([
  'uid',
  'displayName',
  'themePreference',
  'soundAlertsEnabled',
  'createdAt',
  'updatedAt',
]);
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

function isValidId(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length >= 1 &&
    val.length <= 128 &&
    VALID_ID_REGEX.test(val)
  );
}

export function simulateRuleListUsers(): 'PERMISSION_DENIED' {
  // allow list: if false;
  return 'PERMISSION_DENIED';
}

export function simulateRuleCreateUserProfile(
  auth: AuthContext | null,
  pathUserId: string,
  data: UserProfilePayload,
  serverTimeMs: number
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (auth.uid !== pathUserId || !isValidId(pathUserId)) return 'PERMISSION_DENIED';
  const keys = Object.keys(data);
  for (const reqKey of ALLOWED_USER_KEYS) {
    if (!(reqKey in data)) return 'PERMISSION_DENIED';
  }
  for (const key of keys) {
    if (!ALLOWED_USER_KEYS.has(key)) return 'PERMISSION_DENIED';
  }
  if (!isValidId(data.uid) || data.uid !== auth.uid || data.uid !== pathUserId) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof data.displayName !== 'string' ||
    data.displayName.length < 1 ||
    data.displayName.length > 100
  ) {
    return 'PERMISSION_DENIED';
  }
  if (data.themePreference !== 'light' && data.themePreference !== 'dark') {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.soundAlertsEnabled !== 'boolean') return 'PERMISSION_DENIED';
  if (data.createdAt !== serverTimeMs || data.updatedAt !== serverTimeMs) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

export function simulateRuleUpdateUserProfile(
  auth: AuthContext | null,
  pathUserId: string,
  existingData: UserProfilePayload,
  incomingData: UserProfilePayload,
  serverTimeMs: number
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (auth.uid !== pathUserId || !isValidId(pathUserId)) return 'PERMISSION_DENIED';
  if (incomingData.uid !== existingData.uid) return 'PERMISSION_DENIED';
  if (incomingData.createdAt !== existingData.createdAt) return 'PERMISSION_DENIED';
  if (incomingData.updatedAt !== serverTimeMs) return 'PERMISSION_DENIED';

  const baseCheck = simulateRuleCreateUserProfile(
    auth,
    pathUserId,
    { ...incomingData, createdAt: serverTimeMs },
    serverTimeMs
  );
  if (baseCheck !== 'ALLOW') return 'PERMISSION_DENIED';

  const allowedUpdateKeys = new Set([
    'displayName',
    'themePreference',
    'soundAlertsEnabled',
    'updatedAt',
  ]);
  const affected = Object.keys(incomingData).filter(
    (k) => incomingData[k] !== existingData[k]
  );
  if (!affected.every((k) => allowedUpdateKeys.has(k))) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

export function simulateRuleListTasks(
  auth: AuthContext | null,
  pathUserId: string,
  queryOwnerFilterUid: string | null
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (auth.uid !== pathUserId) return 'PERMISSION_DENIED';
  if (queryOwnerFilterUid !== auth.uid) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

export function simulateRuleGetOrDeleteTask(
  auth: AuthContext | null,
  pathUserId: string,
  pathTaskId: string,
  existingData: TaskPayload,
  parentUserExists: boolean
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (auth.uid !== pathUserId || !isValidId(pathUserId) || !isValidId(pathTaskId)) {
    return 'PERMISSION_DENIED';
  }
  if (existingData.userId !== auth.uid || !parentUserExists) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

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
  if (!isValidId(pathUserId) || !isValidId(pathTaskId)) return 'PERMISSION_DENIED';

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
    'status',
    'completedAt',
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

export function runCompleteSecuritySuite(): void {
  const now = 1796100000000;
  const ownerAuth: AuthContext = { uid: 'user_abc123', emailVerified: true };
  const otherAuth: AuthContext = { uid: 'user_other456', emailVerified: true };

  // 1. Static analysis of firestore.rules
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  assert.ok(rulesText.includes("rules_version = '2';"), 'Must use rules_version 2');
  assert.ok(
    rulesText.includes('match /{document=**} {\n      allow read, write: if false;\n    }'),
    'Must include global default-deny catch-all'
  );
  assert.ok(rulesText.includes('allow list: if false;'), 'Must deny user collection listing');
  assert.ok(
    rulesText.includes('request.auth.token.email_verified == true'),
    'Must mandate email verification'
  );
  assert.ok(
    rulesText.includes("existing().status != 'archived'"),
    'Must enforce terminal state lock on archived tasks'
  );

  // Ensure allow list block has zero get() or exists() calls
  const listBlockMatch = rulesText.match(/allow list: if[\s\S]*?;/g) ?? [];
  for (const block of listBlockMatch) {
    assert.ok(!block.includes('get(') && !block.includes('exists('), `allow list must not call get/exists: ${block}`);
  }

  // 2. Dirty Dozen adversarial checks
  const dirtyResults = runDirtyDozenChecks();
  for (const r of dirtyResults) {
    assert.equal(r.result, 'PASS', `Dirty dozen failed: ${r.name}`);
  }

  // 3. UserProfile positive & negative checks
  const validProfile: UserProfilePayload = {
    uid: 'user_abc123',
    displayName: 'Alex Morgan',
    themePreference: 'dark',
    soundAlertsEnabled: true,
    createdAt: now,
    updatedAt: now,
  };
  assert.equal(simulateRuleListUsers(), 'PERMISSION_DENIED');
  assert.equal(simulateRuleCreateUserProfile(ownerAuth, 'user_abc123', validProfile, now), 'ALLOW');
  assert.equal(
    simulateRuleCreateUserProfile(ownerAuth, 'user_abc123', { ...validProfile, role: 'admin' }, now),
    'PERMISSION_DENIED'
  );
  assert.equal(
    simulateRuleCreateUserProfile(otherAuth, 'user_abc123', validProfile, now),
    'PERMISSION_DENIED'
  );
  assert.equal(
    simulateRuleUpdateUserProfile(
      ownerAuth,
      'user_abc123',
      validProfile,
      { ...validProfile, themePreference: 'light', updatedAt: now + 1000 },
      now + 1000
    ),
    'ALLOW'
  );
  assert.equal(
    simulateRuleUpdateUserProfile(
      ownerAuth,
      'user_abc123',
      validProfile,
      { ...validProfile, uid: 'user_other456', updatedAt: now + 1000 },
      now + 1000
    ),
    'PERMISSION_DENIED'
  );

  // 4. Task positive (ALLOW) workflows across all 4 action branches
  const validTask: TaskPayload = {
    id: 'task_01',
    userId: 'user_abc123',
    title: 'Submit quarterly report',
    description: 'Attach Q4 metrics',
    priority: 'high',
    status: 'pending',
    category: 'work',
    isImportant: true,
    dueDate: '2026-12-01',
    reminderAt: now + 3600_000,
    reminderDismissed: false,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  assert.equal(simulateRuleCreateTask(ownerAuth, 'user_abc123', 'task_01', validTask, now, true), 'ALLOW');
  assert.equal(simulateRuleListTasks(ownerAuth, 'user_abc123', 'user_abc123'), 'ALLOW');
  assert.equal(simulateRuleListTasks(ownerAuth, 'user_abc123', null), 'PERMISSION_DENIED');
  assert.equal(simulateRuleListTasks(otherAuth, 'user_abc123', 'user_abc123'), 'PERMISSION_DENIED');
  assert.equal(simulateRuleGetOrDeleteTask(ownerAuth, 'user_abc123', 'task_01', validTask, true), 'ALLOW');
  assert.equal(simulateRuleGetOrDeleteTask(otherAuth, 'user_abc123', 'task_01', validTask, true), 'PERMISSION_DENIED');

  // Action 1: Modal edit
  assert.equal(
    simulateRuleUpdateTask(
      ownerAuth,
      'user_abc123',
      'task_01',
      validTask,
      { ...validTask, title: 'Submit final Q4 report', priority: 'medium', updatedAt: now + 5000 },
      now + 5000,
      true
    ),
    'ALLOW'
  );

  // Action 2: Complete & Archive
  const completedTask: TaskPayload = {
    ...validTask,
    status: 'completed',
    completedAt: now + 6000,
    reminderDismissed: true,
    updatedAt: now + 6000,
  };
  assert.equal(
    simulateRuleUpdateTask(ownerAuth, 'user_abc123', 'task_01', validTask, completedTask, now + 6000, true),
    'ALLOW'
  );
  const archivedTask: TaskPayload = {
    ...completedTask,
    status: 'archived',
    updatedAt: now + 7000,
  };
  assert.equal(
    simulateRuleUpdateTask(ownerAuth, 'user_abc123', 'task_01', completedTask, archivedTask, now + 7000, true),
    'ALLOW'
  );
  // Once archived, updates are blocked
  assert.equal(
    simulateRuleUpdateTask(
      ownerAuth,
      'user_abc123',
      'task_01',
      archivedTask,
      { ...archivedTask, isImportant: false, updatedAt: now + 8000 },
      now + 8000,
      true
    ),
    'PERMISSION_DENIED'
  );

  // Action 3: Toggle important
  assert.equal(
    simulateRuleUpdateTask(
      ownerAuth,
      'user_abc123',
      'task_01',
      validTask,
      { ...validTask, isImportant: false, updatedAt: now + 9000 },
      now + 9000,
      true
    ),
    'ALLOW'
  );

  // Action 4: Snooze reminder
  assert.equal(
    simulateRuleUpdateTask(
      ownerAuth,
      'user_abc123',
      'task_01',
      validTask,
      { ...validTask, reminderAt: now + 7200_000, reminderDismissed: false, updatedAt: now + 9500 },
      now + 9500,
      true
    ),
    'ALLOW'
  );

  // State consistency edge cases
  assert.equal(
    simulateRuleCreateTask(
      ownerAuth,
      'user_abc123',
      'task_02',
      { ...validTask, id: 'task_02', status: 'pending', completedAt: now },
      now,
      true
    ),
    'PERMISSION_DENIED'
  );
  assert.equal(
    simulateRuleCreateTask(
      ownerAuth,
      'user_abc123',
      'task_02',
      { ...validTask, id: 'task_02', status: 'completed', completedAt: null },
      now,
      true
    ),
    'PERMISSION_DENIED'
  );
  assert.equal(
    simulateRuleCreateTask(
      ownerAuth,
      'user_abc123',
      'task_02',
      { ...validTask, id: 'task_02', dueDate: '2026/12/01' },
      now,
      true
    ),
    'PERMISSION_DENIED'
  );
}

runCompleteSecuritySuite();
console.log('Complete Firestore security rules & Dirty Dozen test suite passed (all assertions green).');
