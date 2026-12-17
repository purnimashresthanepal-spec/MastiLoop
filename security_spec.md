# MastiLoop Stages 2–6 Security Specification

## 1. Data Invariants
1. **Identity Ownership & PII Isolation**: `/users/{userId}/private/info` remains strictly owner-only (`request.auth.uid == userId`). Public profiles at `/users/{userId}` exclude all PII and can only be listed when `discoverableBy == 'everyone'` (or own doc).
2. **Unique Usernames (`/usernames/{username}`)**: Usernames must match `^[a-z0-9_]{3,24}$` and can only be created when `incoming().uid == request.auth.uid` and the owner's `/users/{uid}` exists; deletes require `existing().uid == request.auth.uid`. List queries on `/usernames` are disabled to prevent username enumeration.
3. **Friend Requests (`/friendRequests/{requestId}`)**: `requestId` must equal `{fromUid}_{toUid}`, `fromUid == request.auth.uid`, `toUid != request.auth.uid`, initial `status == 'pending'`, target `/users/{toUid}` exists, and recipient has not blocked sender. Only recipient (`toUid`) may transition `pending` -> `accepted` or `rejected` (terminal state lock). Accepting atomically requires `existsAfter(/databases/$(database)/documents/friendships/{friendshipId})`.
4. **Friendships (`/friendships/{friendshipId}`)**: `friendshipId` equals `{uidA}_{uidB}` with `uidA < uidB` and `users == [uidA, uidB]`. Creation requires atomic acceptance of the corresponding `friendRequests` doc (`getAfter(...) == 'accepted'`). List queries require `request.auth.uid in existing().users`. Either participant can delete to unfriend.
5. **Blocks (`/users/{userId}/blocks/{blockedUid}`)**: Strictly owner-managed (`request.auth.uid == userId` and `blockedUid != userId`), enforcing Master Gate parent existence on create.
6. **Direct WebRTC Calls (`/calls/{callId}` & `/calls/{callId}/candidates/{candidateId}`)**: Only verified users may create a call with `callerUid == request.auth.uid`, `calleeUid != callerUid`, `status == 'ringing'`, mutual non-block, and callee `callsAllowedFrom` check (`'everyone'`, or `'friends'` with `/friendships/{orderedId}`). Only `participants` (`[callerUid, calleeUid]`) can read, list, update, or exchange ICE candidates. Terminal states (`declined`, `ended`) are permanently locked.
7. **Group Room Calls (`/roomCalls/{roomId}` + `participants` + `signals`)**: Participants manage only their own `/participants/{uid}` document; directed WebRTC signals can only be created by active participants and read/deleted only by `senderUid` or `targetUid`.
8. **Global Table Votes & Notes (`/dailyPollVotes/{voteId}`, `/dailyNotes/{noteId}`)**: `voteId` must equal `{topicId}_{request.auth.uid}` (`topicId == 'global_daily_table'`), `voterUid == request.auth.uid`, and `optionId in ['tea', 'walk', 'chat', 'sketch']`. Daily notes require `authorUid == request.auth.uid`, bounded `text` (`1..280`), and immutable author/createdAt; neither allows PII.
9. **Community Memberships (`/communityMemberships/{membershipId}`)**: Deterministic ID `{communityId}_{request.auth.uid}`, `communityId in ['com-nepal', 'com-travel', 'com-lang', 'com-creative']`, `uid == request.auth.uid`, `active == true`. Only owner may create or delete; updates disabled.
10. **Room Hangout Messages (`/roomMessages/{messageId}`)**: `roomId in ['r-travel', 'r-lang', 'r-game-night', 'r-tea']`, `senderUid == request.auth.uid`, bounded `text` (`1..1000`), immutable after creation (`update: false`), list scoped strictly to `existing().roomId in [...]`.
11. **Two Truths Cards (`/twoTruths/{cardId}`)**: `authorUid == request.auth.uid`, `status == 'published'`, `statements` strictly size 3 with validated strings, `lieIndex in [0, 1, 2]`, bounded `explanation` (`1..280`). Only `authorUid` can delete; updates disabled.
12. **Private Safety Reports (`/safetyReports/{reportId}`)**: Strictly reporter-isolated (`reporterUid == request.auth.uid` on create/get/list), immutable `status == 'submitted'`, server timestamp `createdAt == request.time`, and updates/deletes forbidden (`if false`).

## 2. The "Dirty Dozen" Adversarial Payloads
All adversarial payloads below MUST fail validation / security rules (`PERMISSION_DENIED`):
1. Unauthenticated read/write to any MastiLoop collection (`/users`, `/friendRequests`, `/calls`, `/dailyPollVotes`, `/dailyNotes`, `/communityMemberships`, `/roomMessages`, `/twoTruths`, `/safetyReports`).
2. Unverified email (`email_verified: false`) writing any collection.
3. Blanket `list` on `/users` without `discoverableBy == 'everyone'`, or listing `/safetyReports` belonging to another user.
4. Reading `/users/{otherUid}/private/info` or `/safetyReports/{otherReportId}` as non-owner.
5. Claiming `/usernames/{handle}` with another user's `uid` or listing `/usernames`.
6. Sending a friend request with `fromUid != request.auth.uid`, `toUid == fromUid`, non-pending status, or forged `requestId`.
7. Updating a friend request as the sender (`fromUid`) to self-accept, or mutating a non-pending (`accepted`/`rejected`) request.
8. Creating a friendship directly without an atomic accepted `friendRequests` write, or voting in `/dailyPollVotes/{topic}_{otherUid}` for another user.
9. Shadow/ghost fields (`isAdmin: true`, `status: 'resolved'`) on `/users/{uid}`, `/twoTruths/{cardId}`, or `/safetyReports/{reportId}`.
10. Oversized strings (`displayName` > 28, `dailyNotes.text` > 280, `roomMessages.text` > 1000, `offerSdp` > 24000) or invalid `roomId` / `communityId` / `optionId` / `lieIndex`.
11. Sending a friend request or initiating `/calls/{callId}` when blocked or restricted by privacy settings.
12. Forging client-side timestamps (`createdAt` / `updatedAt`), mutating `authorUid` or `statements` on `/twoTruths`, or updating/deleting `/safetyReports`.
