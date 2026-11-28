# MUSE Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the authenticated owner (`request.auth.uid == userId`), and `uid` must match `request.auth.uid`.
2. Subcollections (`/users/{userId}/favorites`, `/users/{userId}/playlists`, `/users/{userId}/queue`) require parent `/users/{userId}` existence for single-document writes and strict `ownerId == request.auth.uid` checks on `list` queries.
3. A `CommunityTrack` at `/tracks/{trackId}` is publicly readable (`get`/`list`) only when `isPublic == true` (or by its `uploaderId`). Creation and updates require verified authentication (`email_verified == true`), strict field allowlisting (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly()` on update), immutable `uploaderId`/`createdAt`, and server `request.time` timestamps.
4. No user may inject extra shadow fields, oversized strings (> maxLength), unbounded arrays (> 100 items), or malformed document IDs.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Track Create**: Authenticated User A attempts to create `/tracks/t1` with `uploaderId: "user_B"`. -> **DENIED**.
2. **Shadow Field Injection on User Create**: User A sends `{ uid, username, displayName, role: "listener", isAdmin: true, createdAt, updatedAt }`. -> **DENIED** (`hasOnly` rejects `isAdmin`).
3. **Unverified Email Upload**: User with `email_verified: false` attempts to create a track in `/tracks`. -> **DENIED**.
4. **Uploader Hijack on Track Update**: User B attempts to update User A's track `/tracks/t1`. -> **DENIED**.
5. **Immutable Field Tampering**: User A updates `/tracks/t1` and attempts to change `uploaderId` or `createdAt`. -> **DENIED**.
6. **Client Timestamp Forgery**: User A creates a track with `createdAt: Timestamp(2020-01-01)` instead of `request.time`. -> **DENIED**.
7. **Oversized Lyrics / Denial of Wallet**: User A submits `lyrics` of length 20,000 chars (> 8000 limit). -> **DENIED**.
8. **ID Poisoning**: User A writes to `/tracks/../../admin` or a 300-char ID. -> **DENIED** (`isValidId` regex/length guard).
9. **PII / Profile Snooping**: User B attempts `get` or `list` on `/users/{userA}` or `/users/{userA}/favorites`. -> **DENIED**.
10. **Unbounded Playlist Array**: User A writes 150 `trackIds` into `/users/{userA}/playlists/p1` (> 100 max). -> **DENIED**.
11. **Invalid Track Type / BPM Out of Bounds**: User A creates a track with `bpm: 999` or `sourceType: "malware"`. -> **DENIED**.
12. **Blanket List Scrape on Private Tracks**: Unauthenticated user runs `list` on `/tracks` without `where("isPublic", "==", true)`. -> **DENIED**.
