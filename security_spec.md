# MastiLoop Stage 1 Security Specification

## 1. Data Invariants
1. **Identity Ownership**: `/users/{userId}` and `/users/{userId}/private/info` can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId` and `data.uid == request.auth.uid`.
2. **PII Isolation**: Email addresses (`email`) and auth provider metadata are strictly isolated inside `/users/{userId}/private/info` and are absent from `/users/{userId}`.
3. **Immutability & Temporal Integrity**: `uid` and `createdAt` cannot be modified after creation; `createdAt`, `lastActiveAt`, and `updatedAt` must equal `request.time`.
4. **Atomic Creation**: `/users/{userId}/private/info` cannot be orphaned; creation requires `existsAfter(/databases/$(database)/documents/users/$(userId))`.
5. **Adult Eligibility & Bounds**: `ageConfirmed` must be `true`, `displayName` must be 2..28 characters, `bio` <= 240 characters, `interests` between 1 and 5 strings, and document IDs must match `^[a-zA-Z0-9_\-]+$` (<= 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads
All 12 payloads below MUST fail validation / security rules (`PERMISSION_DENIED`):

1. **Unauthenticated read/write** (`auth: null` reading or writing `/users/u1`) -> Denied by `isVerifiedUser()`.
2. **Unverified email spoofing** (`email_verified: false` writing `/users/u1`) -> Denied by `email_verified == true`.
3. **Identity spoofing on create** (`auth.uid: "u1"` creating `/users/u2` or setting `data.uid: "u2"`) -> Denied by `isOwner(userId)` & `data.uid == request.auth.uid`.
4. **Shadow / Ghost field injection** (adding `isAdmin: true` or `role: "moderator"` to `/users/u1`) -> Denied by `keys().hasOnly(...)` & `affectedKeys().hasOnly(...)`.
5. **Cross-user PII read** (`auth.uid: "u2"` reading `/users/u1/private/info`) -> Denied by `isOwner(userId)`.
6. **Blanket list query** (`list` on `/users` without `where('uid', '==', auth.uid)`) -> Denied by `existing().uid == request.auth.uid`.
7. **ID poisoning** (150-char or slash-injected `{userId}` path) -> Denied by `isValidId(userId)`.
8. **Value poisoning / displayName overflow** (`displayName` > 28 chars or empty, or non-hex `avatarColor`) -> Denied by `isValidUserPublicProfile()`.
9. **Unbounded array injection** (`interests` with 6+ items or non-string first item) -> Denied by `interests.size() <= 5 && interests[0] is string`.
10. **Immutable field mutation** (updating `createdAt` or `uid` on `/users/u1`) -> Denied by `incoming().createdAt == existing().createdAt && incoming().uid == existing().uid`.
11. **Timestamp forgery** (client passes custom `Date` for `createdAt`, `lastActiveAt`, or `updatedAt` instead of `request.time`) -> Denied by `== request.time`.
12. **Orphaned private PII write or invalid docId** (`docId: "other"` or creating `/users/u1/private/info` without `/users/u1`) -> Denied by `docId == 'info'` & `existsAfter(...)`.
