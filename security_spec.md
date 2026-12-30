# Hyperdrive — Beyond Limits · Firestore Security Specification

## Collections & Ownership Model
1. `/users/{userId}` (`UserProfile`):
   - Strictly private to `request.auth.uid == userId` (`email_verified == true`) or authorized Owner Admins enforced exclusively inside `firestore.rules`.
   - Unauthenticated access, cross-user reads, and cross-user writes are denied.
   - No admin privilege escalation (`uid` and `createdAt` immutable after creation; `lightSpeedUnlocked` cannot be enabled by non-admins).
2. `/leaderboard/{entryId}` (`LeaderboardEntry`):
   - Public `get`/`list` allowed only on `/leaderboard` (non-PII telemetry only: `driverName`, `avatarId`, `customAvatarDataUrl`, `vehicleId`, `mapId`, `topSpeedKmh`, `bestDriftScore`, `totalDistanceKm`, `playtimeSeconds`, `achievementRank`, `unlockedVehicles`, `lightSpeedUnlocked`, `overallScore`, `isAdminRecord`), while **writes** (`create`/`update`/`delete`) require verified authentication (`isSignedIn()`), strict ownership (`ownerId == request.auth.uid`), valid `entryId` (`^[a-zA-Z0-9_-]{3,80}$`), and complete schema/bounds checks.
   - Leaderboard `list` queries are limited to Top 100 (`request.query.limit <= 100`).
3. `/adminAccess/{userId}`:
   - Read-only `get` probe (`allow get: if isValidId(userId) && isOwner(userId) && isAuthorizedAdminEmail(); allow list, create, update, delete: if false;`) used solely to confirm owner admin access from Firebase without exposing any admin emails in client source code or bundles.
4. `/test/connection`:
   - Read-only `get` probe (`allow get: if true; allow list, write: if false;`) used solely by `testConnection()` to verify Firestore online reachability without leaking PII or permitting writes.

## Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read/write to `/users/{userId}` -> DENIED.
2. Unauthenticated write/delete to `/leaderboard/{entryId}` -> DENIED.
3. Unverified email account (`email_verified == false`) writing `/users/{uid}` or `/leaderboard/{id}` -> DENIED.
4. Cross-user impersonation (`uid != request.auth.uid` or `ownerId != request.auth.uid`) -> DENIED.
5. Ownership hijack on update (`ownerId` mutated from original `resource.data.ownerId`) -> DENIED.
6. Immutable timestamp forgery (`createdAt` altered on update or `updatedAt != request.time`) -> DENIED.
7. Unexpected extra fields injected (`__proto__`, `role: 'admin'`, `superAdmin: true`) -> DENIED via `hasOnly`.
8. Non-admin setting `lightSpeedUnlocked: true` or injecting malformed `customAvatarDataUrl` -> DENIED.
9. Invalid enum injection (`selectedVehicle == 'hacked'`, `selectedMap == '../../etc'`, `graphicsPreset == 'bogus'`) -> DENIED.
10. Negative or NaN/extreme out-of-range telemetry (`topSpeedKmh < 0`, `topSpeedKmh > 1200000000`, `bestDriftScore < 0`, `totalDistanceKm < 0`) -> DENIED.
11. Malformed document ID traversal (`entryId` with spaces, slashes, >80 chars) -> DENIED via `isValidId`.
12. Recursive/wildcard collection access to undeclared paths (`/admin_secrets/1`) -> DENIED (default fail-closed).
