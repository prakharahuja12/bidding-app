---
name: realtime-protocol
description: Use for any Socket.IO event, payload, room, snapshot, version-gap, idempotency or reconnect code in this project. Also use when adding a new admin command or a new field to any broadcast. Prevents leaks of hidden data and duplicate or out-of-order handling.
---
# Realtime protocol
Contracts live in packages/shared/src/contracts and are frozen after T1.1 approval. Verify Socket.IO behavior against the docs for the lockfile version (server and client majors must match).

## Events (proposal)
- Client -> server: bid:place {lotId, amount, clientBidId}; admin:start | pause {reason} | resume | next | undoLastSale {reason} | override {seniorId, amount, reason} | assign {juniorId, teamId, reason} | skip | reorder | end; state:request
- Server -> clients (per-role projection): state:snapshot {version, serverNow, ...}, lot:opened, bid:accepted, timer:extended, lot:sold, lot:unsold, auction:paused {reason}, auction:resumed, team:updated, queue:updated (only if visible)
- Server -> one client: bid:rejected {clientBidId, code}, you:outbid, you:budget {budget, maxBid, slotsLeft}
- Reject codes: NOT_LIVE, PAUSED, TIMER_ENDED, LOT_MISMATCH, BELOW_MIN_INCREMENT, ABOVE_MAX_BID, INSUFFICIENT_BUDGET, TEAM_FULL, ALREADY_LEADING, TOO_LATE, ALREADY_SOLD, RATE_LIMITED, FORBIDDEN

## Rules
1. Rooms: event:{id}:public (no budgets, no hidden queue), event:{id}:seniors, user:{id} (private), event:{id}:admin.
2. Build payloads only through per-role projection functions. Never emit raw state.
3. Every broadcast has a monotonic `version`. A client that sees a gap sends state:request.
4. On reconnect the client fetches the snapshot FIRST, then applies events newer than its version. Do not rely on Socket.IO connection state recovery for correctness.
5. Dedupe bids by (event, senior, clientBidId). Offline bids are rejected, never queued.
6. Every payload includes serverNow; clients only display time from it.
7. Authorize each event by role at handler level, not only at connect.

## Test helper
Capture all frames received by a spectator socket and assert no budget field and no hidden queue field appears (T3.6, T7.2).
