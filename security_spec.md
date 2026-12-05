# Security Specification: FO Closure Manager

## 1. Data Invariants
1. **Strict Ownership**: Every `Closure` and `CoreConnection` document MUST carry `ownerId == request.auth.uid`, immutable after creation.
2. **Verified Identity**: All read/write operations require an authenticated user (`request.auth != null`), and all writes require `request.auth.token.email_verified == true`.
3. **Parent-Child Relational Integrity**: Every `CoreConnection` under `/closures/{closureId}/cores/{coreId}` MUST have `closureId == closureId` (matching its path) and its parent `/closures/{closureId}` document MUST exist (`existsAfter`) and belong to the same `request.auth.uid`.
4. **FO Color & Connection Enum Integrity**: `connectionType` MUST be one of `['NONE', 'TX', 'RX', 'MIDI']`, `validationStatus` (when present) MUST be one of `['VALID', 'INCOMPLETE', 'ERROR', 'NEEDS REVIEW']`, `timSerpo` (when present) MUST be a string <= 80 chars, `servicePairId` (when present) MUST be a string <= 80 chars, and `tubeA`, `coreA`, `tubeB`, `coreB` MUST be one of the 12 standard FO colors (`Biru`, `Orange`, `Hijau`, `Coklat`, `Abu-abu`, `Putih`, `Merah`, `Hitam`, `Kuning`, `Ungu`, `Pink`, `Toska`).
5. **Immutable Creation & Server Timestamps**: `createdAt` on `/closures/{closureId}` and `/users/{userId}` MUST equal `request.time` on create and remain unchanged on update. `updatedAt` MUST equal `request.time` on both create and update.
6. **PII Isolation**: `/users/{userId}` stores email/displayName and is strictly readable and writable only when `request.auth.uid == userId` (`list` is explicitly denied).

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/List**: Anonymous `get`/`list` on `/closures` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Closure Read**: User B attempts `get` on User A's `/closures/{closureId}` -> `PERMISSION_DENIED`.
3. **Cross-Tenant List Scraping**: User B attempts `list` on `/closures` without `where('ownerId', '==', userB.uid)` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User B creates `/closures/{id}` with `ownerId: userA.uid` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: User A creates `/closures/{id}` with extra field `isAdmin: true` -> `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`).
6. **Unverified Email Write**: User with `email_verified: false` attempts to create `/closures/{id}` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/closures/bad$id..with..chars` or > 64 chars -> `PERMISSION_DENIED` (`isValidId` regex/length guard).
8. **Invalid FO Color Enum**: Create `/closures/{id}/cores/{coreId}` with `tubeA: "NeonPurple"` -> `PERMISSION_DENIED`.
9. **Orphaned Core Write**: Create `/closures/nonexistent/cores/core_1` without parent closure -> `PERMISSION_DENIED` (`existsAfter`/`getAfter` Master Gate).
10. **Cross-Owner Core Injection**: User B creates `/closures/{userAClosureId}/cores/core_1` -> `PERMISSION_DENIED` (parent `ownerId != userB.uid`).
11. **Immutable Timestamp Tampering**: User A updates `/closures/{id}` and alters `createdAt` or sets `updatedAt` to a client-forged past timestamp -> `PERMISSION_DENIED`.
12. **PII Leak via Users List/Get**: User B attempts `list` on `/users` or `get` on `/users/{userA.uid}` -> `PERMISSION_DENIED`.
