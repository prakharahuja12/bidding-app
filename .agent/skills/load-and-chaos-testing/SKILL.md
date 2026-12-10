---
name: load-and-chaos-testing
description: Use for performance, load, reconnect-storm, crash-recovery or double-submit work, and before claiming goals G2 or G3 are met. Defines how latency is measured and reported.
---
# Load and chaos testing
- Tool: a Node script using socket.io-client (or k6 if WebSocket/Socket.IO support is verified).
- Scenario: ramp to 250 spectators and 20 bidders; run 25 lots; bidders bid with random delays.
- Metric: bid-to-broadcast = time from bid:place sent to bid:accepted received by a spectator; report p50, p95, p99 and error counts.
- Pass: p95 under 1 s on the target instance size (G2).
- Chaos: kill the server at 10 s left, restart, assert remaining time and no lost bids; disconnect all clients at once and reconnect with jitter; send the same clientBidId twice.
- Report: attach a short markdown report with numbers and the instance size used.
