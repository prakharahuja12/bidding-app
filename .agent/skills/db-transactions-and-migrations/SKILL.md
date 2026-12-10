---
name: db-transactions-and-migrations
description: Use for any schema change, migration, seed, SQL query on bids, sales, budgets or lots, or any code that must be atomic. Use before writing a transaction or a Drizzle migration. Schema changes need user approval under Balanced review.
---
# DB transactions and migrations
Verify Postgres row-locking behavior and Drizzle syntax against official docs for the versions in use.
## Transaction pattern for bids and sales
1. Enter the event's serial queue. 2. BEGIN. 3. Lock the live lot row and the bidder's team row (SELECT ... FOR UPDATE, always in the same order to avoid deadlocks). 4. Validate with packages/shared rules. 5. Insert the bid with next seq; update leading bid; write audit_log. 6. COMMIT. 7. Broadcast after commit, never before.
## Invariants as constraints
- CHECK (budget_remaining >= 0)
- Partial unique index on sales(junior_id) WHERE voided_at IS NULL
- UNIQUE (event_id, senior_id, client_bid_id) on bids
- audit_log append-only (revoke UPDATE/DELETE or trigger)
- Every table has event_id; all queries are scoped by it.
## Migrations
Small, reversible where possible, one concern each; never edit an applied migration; test on a copy of seed data; no destructive migration without approval. Test: recompute each team's budget from sales and compare with the stored value.
