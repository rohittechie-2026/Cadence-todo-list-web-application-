# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Ownership & Master Gate**: Every task document at `/users/{userId}/tasks/{taskId}` belongs exclusively to `{userId}` (`request.auth.uid == userId`), requires the parent `/users/{userId}` document to exist, and mandates `data.userId == request.auth.uid` and `data.id == taskId`.
2. **Verified Email Mandate**: All reads and writes require an authenticated session (`request.auth != null`) with a verified email (`request.auth.token.email_verified == true`).
3. **PII Isolation & Zero Enumeration**: `/users/{userId}` stores only non-PII workspace preferences (`uid`, `displayName`, `themePreference`, `soundAlertsEnabled`, timestamps). `allow list` on `/users` is explicitly denied (`false`) to prevent user enumeration.
4. **Query Enforcer**: `allow list` on `/users/{userId}/tasks` explicitly checks `isOwner(userId) && resource.data.userId == request.auth.uid` without `get()` or `exists()` calls (preventing O(n) read amplification).
5. **Strict Key & Type Allowlisting**: Both `create` and `update` reject shadow/ghost fields via `keys().hasAll(...) && keys().hasOnly(...)` and `affectedKeys().hasOnly(...)` combined with `isValidUserProfile()` / `isValidTask()`.
6. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain immutable forever (`incoming().createdAt == existing().createdAt`). `updatedAt` must equal `request.time` on both create and update. `uid`, `id`, and `userId` are immutable after creation.
7. **Terminal State Locking**: Tasks in `status == 'archived'` are permanently locked against updates (`existing().status != 'archived'`), permitting only read or delete by the owner.
8. **State Consistency**: When `status == 'pending'`, `completedAt` must be `null`; when `status == 'completed'` or `'archived'`, `completedAt` must be a `timestamp`.

---

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload / Action | Expected Result |
|---|---------------|-------------|----------------------------|-----------------|
| 1 | **Identity Spoofing (Cross-User Write)** | `/users/victimUid/tasks/t1` | Authenticated as `attackerUid`, `{ userId: "victimUid", id: "t1", ... }` | `PERMISSION_DENIED` (`isOwner(userId)` fails) |
| 2 | **Body UID Mismatch** | `/users/attackerUid/tasks/t1` | Authenticated as `attackerUid`, `{ userId: "victimUid", id: "t1", ... }` | `PERMISSION_DENIED` (`data.userId == request.auth.uid` fails) |
| 3 | **Unverified Email Bypass** | `/users/u1/tasks/t1` | `request.auth.token.email_verified == false`, valid task body | `PERMISSION_DENIED` (`isVerified()` fails) |
| 4 | **Shadow / Ghost Field Injection (Create)** | `/users/u1/tasks/t1` | Valid task fields + `{ isAdmin: true }` or `{ role: "admin" }` | `PERMISSION_DENIED` (`keys().hasOnly(...)` rejects extra key) |
| 5 | **Shadow / Ghost Field Injection (Update)** | `/users/u1/tasks/t1` | Update `title` + `{ isVerified: true }` | `PERMISSION_DENIED` (`affectedKeys().hasOnly(...)` fails) |
| 6 | **ID Poisoning (Oversized / Invalid Path ID)** | `/users/u1/tasks/../../etc/passwd` or 500-char ID | Create task with invalid regex characters or `size() > 128` | `PERMISSION_DENIED` (`isValidId(taskId)` fails) |
| 7 | **Denial of Wallet (1MB String Bomb)** | `/users/u1/tasks/t1` | Valid keys, `title` = 50,000 chars or `description` = 200,000 chars | `PERMISSION_DENIED` (`title.size() <= 160`, `description.size() <= 1000`) |
| 8 | **Timestamp Backdating (Temporal Spoofing)** | `/users/u1/tasks/t1` | Create with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` | `PERMISSION_DENIED` (`incoming().createdAt == request.time` fails) |
| 9 | **Immutable Field Mutation** | `/users/u1/tasks/t1` | Update attempt changing `createdAt` or `userId` or `id` | `PERMISSION_DENIED` (action allowlist & immutability guard fail) |
| 10 | **Terminal State Bypass** | `/users/u1/tasks/t1` | Existing task has `status: "archived"`; update attempts `status: "pending"` | `PERMISSION_DENIED` (`existing().status != 'archived'` fails) |
| 11 | **Value Poisoning (Type/Enum Mismatch)** | `/users/u1/tasks/t1` | Update `priority: "CRITICAL_HACK"` or `title: 12345` | `PERMISSION_DENIED` (`isValidTask()` fails enum/type check) |
| 12 | **User Enumeration (Blanket List)** | `/users` | `list` query on `/users` collection by any signed-in user | `PERMISSION_DENIED` (`allow list: if false` on `/users`) |
