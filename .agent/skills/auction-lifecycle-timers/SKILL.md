---
name: auction-lifecycle-timers
description: Use for any change to auction state transitions, lot timers, pause and resume, anti-sniping, sale finalization timing, or server-restart recovery. Use before editing apps/server/src/auction/machine.ts or timer.ts.
---
# Auction lifecycle and timers
## State machine
NOT_STARTED -> PLAYER_LIVE(BIDDING | PAUSED) -> SOLD | UNSOLD -> BETWEEN_LOTS -> NEXT_PLAYER ... -> COMPLETED. Illegal transitions are rejected and logged. Undo is allowed only in BETWEEN_LOTS or PAUSED.

## Timer algorithm
- lots.ends_at is persisted; the server arms ONE timeout for it.
- Valid bid inside the anti-snipe window (default 5 s) extends ends_at by the extension (default 3 s) up to maxExtensions (default 5); re-arm the timeout.
- Pause stores paused_remaining_ms and clears the timeout. Resume sets ends_at = now + remaining.
- On boot: live lot with ends_at in the past -> finalize; paused -> stay paused; otherwise re-arm.
- Finalization runs through the same per-event serial queue and transaction as bids, so a last-millisecond bid and the timer cannot both win.

## Tests
Use a fake clock. Cover: extension cap, pause at 12 s then resume leaves 12 s, restart at 10 s left, bid arriving exactly at expiry. Chaos script in tests/chaos.
