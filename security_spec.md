# MastiLoop Stage 2 Security Specification

## 1. Data Invariants
1. **Identity Ownership & PII Isolation**: `/users/{userId}/private/info` remains strictly owner-only (`request.auth.uid == userId`). Public profiles at `/users/{userId}` exclude all PII and can only be listed when `discoverableBy == 'everyone'` (or own doc).
2. **Unique Usernames (`/usernames/{username}`)**: Usernames must match `^[a-z0-9_]{3,24}$` and can only be created when `incoming().uid == request.auth.uid` and the owner's `/users/{uid}` exists; deletes require `existing().uid == request.auth.uid`. List queries on `/usernames` are disabled to prevent username enumeration.
3. **Friend Requests (`/friendRequests/{requestId}`)**: `requestId` must equal `{fromUid}_{toUid}`, `fromUid == request.auth.uid`, `toUid != request.auth.uid`, initial `status == 'pending'`, target `/users/{toUid}` exists, and recipient has not blocked sender. Only recipient (`toUid`) may transition `pending` -> `accepted` or `rejected` (terminal state lock). Accepting atomically requires `existsAfter(/databases/$(database)/documents/friendships/{friendshipId})`.
4. **Friendships (`/friendships/{friendshipId}`)**: `friendshipId` equals `{uidA}_{uidB}` with `uidA < uidB` and `users == [uidA, uidB]`. Creation requires atomic acceptance of the corresponding `friendRequests` doc (`getAfter(...) == 'accepted'`). List queries require `request.auth.uid in existing().users`. Either participant can delete to unfriend.
5. **Blocks (`/users/{userId}/blocks/{blockedUid}`)**: Strictly owner-managed (`request.auth.uid == userId` and `blockedUid != userId`), enforcing Master Gate parent existence on create.
6. **Direct WebRTC Calls (`/calls/{callId}` & `/calls/{callId}/candidates/{candidateId}`)**: Only verified users may create a call with `callerUid == request.auth.uid`, `calleeUid != callerUid`, `status == 'ringing'`, mutual non-block, and callee `callsAllowedFrom` check (`'everyone'`, or `'friends'` with `/friendships/{orderedId}`). Only `participants` (`[callerUid, calleeUid]`) can read, list, update, or exchange ICE candidates. Terminal states (`declined`, `ended`) are permanently locked.
7. **Group Room Calls (`/roomCalls/{roomId}` + `participants` + `signals`)**: Participants manage only their own `/participants/{uid}` document; directed WebRTC signals can only be created by active participants and read/deleted only by `senderUid` or `targetUid`.

## 2. The "Dirty Dozen" Adversarial Payloads
All 12+ adversarial payloads below MUST fail validation / security rules (`PERMISSION_DENIED`):
1. Unauthenticated read/write to `/users`, `/usernames`, `/friendRequests`, `/friendships`, `/blocks`, `/calls`, or `/roomCalls`.
2. Unverified email (`email_verified: false`) writing any collection.
3. Blanket `list` on `/users` without `discoverableBy == 'everyone'` (e.g. attempting to list hidden `'nobody'` profiles).
4. Reading `/users/{otherUid}/private/info` as non-owner.
5. Claiming `/usernames/{handle}` with another user's `uid` or listing `/usernames`.
6. Sending a friend request with `fromUid != request.auth.uid`, `toUid == fromUid`, non-pending status, or forged `requestId`.
7. Updating a friend request as the sender (`fromUid`) to self-accept, or mutating a non-pending (`accepted`/`rejected`) request.
8. Creating a friendship directly without an atomic accepted `friendRequests` write.
9. Updating `/users/{uid}` with shadow/ghost fields (`isAdmin: true`) or modifying `uid` / `createdAt`.
10. Injecting oversized strings (`username` > 24, `displayName` > 28, `bio` > 240, `offerSdp` > 24000) or invalid `avatarColor` / `username` characters.
11. Sending a friend request or initiating a call (`/calls/{callId}`) to a user who has blocked the sender, or who sets `callsAllowedFrom == 'nobody'` (or `'friends'` without an accepted friendship).
12. Forging client-side `createdAt`/`updatedAt` timestamps, hijacking an existing `/calls/{callId}` as a non-participant, or modifying a `declined`/`ended` call.

