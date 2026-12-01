# Security Specification: NaBil-BOT Cloud Account Save

## 1. Authentication & Trust Boundaries
- **Sign-In Provider**: Facebook Authentication via Firebase Auth (`FacebookAuthProvider`, `signInWithPopup`).
- **Identity Verification**: Every request to `/users/{userId}` requires `request.auth != null`, non-anonymous provider (`request.auth.token.firebase.sign_in_provider != 'anonymous'`), valid path ID (`isValidId(userId)`), and strict ownership (`request.auth.uid == userId`).
- **Default Deny**: All unmatched paths (`/{document=**}`) deny `read, write`. Listing `/users` (`allow list`) is explicitly denied (`false`) to prevent account enumeration.

## 2. Role & Access Matrix
| Collection / Path | Get | List | Create | Update | Delete |
|---|---|---|---|---|---|
| `/{document=**}` | Deny | Deny | Deny | Deny | Deny |
| `/users/{userId}` | Owner (`uid == userId`) | Deny | Owner + strict schema + `request.time` timestamps | Owner + strict schema + immutable `ownerUid`/`createdAt` + `affectedKeys` allowlist + `request.time` `updatedAt` | Owner (`uid == userId`) |

## 3. Data Integrity & Anti-Abuse Invariants
- **Strict Field Allowlists**:
  - `create`: `keys().hasAll(...)` and `keys().hasOnly(...)` require exact field set with zero extra injected keys.
  - `update`: `diff(existing()).affectedKeys().hasOnly(...)` blocks tampering with `ownerUid` or `createdAt`.
- **Type & Bounds Validation**:
  - Strings bounded (`displayName` 1..80, `callsign` 1..32, `photoUrl` 0..512, `activeWeapon`/`activeCraft` 1..40).
  - Integer wallets/progress bounded (`coins` 0..100,000,000, `diamonds` 0..10,000,000, `highestLevelUnlocked` 1..100, `bossRushBestStage` 0..20).
  - Arrays bounded (`unlockedWeapons` 1..30, `unlockedCrafts` 1..30).
- **Server Timestamps**:
  - `createdAt == request.time` and `updatedAt == request.time` on `create`.
  - `createdAt == resource.data.createdAt` and `updatedAt == request.time` on `update`.
