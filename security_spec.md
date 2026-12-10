# Milliy Kurash — Firestore Security Spec

## 1. Data Invariants
1. `site_assets/{assetId}`: Only `assetId == 'global_wrestler'` may be written; requires authenticated verified Google user (`email_verified == true`), strict field whitelist, `uploaderUid == request.auth.uid`, `totalChunks <= 64`, `updatedAt == request.time`. Public `get` only (no `list`).
2. `site_assets/{assetId}/chunks/{chunkId}`: Subcollection gated by `exists(/databases/$(database)/documents/site_assets/$(assetId))` and `assetId == 'global_wrestler'`, `bytes` size <= 550000, `uploaderUid == request.auth.uid`, `updatedAt == request.time`. Public `get` only (no `list`).
3. `rooms/{roomCode}`: `roomCode` must be 6 digits (`^[0-9]{6}$`). No `list` allowed (prevents room enumeration). Only signed-in users may `get`. Creation forces `hostUid == request.auth.uid`, `guestUid == null`, `status == 'waiting'`, `createdAt == request.time`, `updatedAt == request.time`. Updates use strict `affectedKeys().hasOnly(...)` action branches, preserve `roomCode`/`hostUid`/`createdAt`, and block writes after `status == 'finished'`.
4. `rooms/{roomCode}/signals/{signalId}`: `signalId` restricted to `['host_ice', 'guest_ice', 'host_state', 'guest_input']`. Master Gate checks parent room `hostUid` or `guestUid == request.auth.uid`, `uid == request.auth.uid`, `updatedAt == request.time`, and bounded `candidates` / `state` / `action` fields.

## 2. Dirty Dozen Attack Vectors (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `site_assets/global_wrestler`.
2. Verified user injecting ghost field (`isAdmin: true`) into `site_assets/global_wrestler`.
3. Verified user spoofing `uploaderUid` as another user in `site_assets/global_wrestler`.
4. Uploading chunk larger than 550000 bytes or under non-existent asset ID.
5. Client-forged `updatedAt` timestamp instead of `request.time`.
6. Listing `rooms` collection to scrape active 6-digit room codes.
7. Creating room with arbitrary string ID (`abc` or 1KB ID) instead of `^[0-9]{6}$`.
8. Creating room with `status: 'playing'` or pre-spoofed `hostUid`.
9. Non-participant updating an active room (`hostOfferSdp` or `status`).
10. Modifying a room after `status == 'finished'` (terminal lock bypass).
11. Non-participant reading or writing `rooms/{roomCode}/signals/host_ice`.
12. Unbounded `candidates` array (> 40 items) or oversized `hostOfferSdp` (> 16KB) in signals/rooms.
