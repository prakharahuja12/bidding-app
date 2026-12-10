---
name: authz-and-privacy-check
description: Use for any new or changed HTTP endpoint, socket event, projection, export, results page, or share link. Checks role permissions, hidden budgets and queue, event scoping, and student privacy before you call the task done.
---
# Authorization and privacy check
## Role x action matrix
- Admin: all setup, live control, exports, audit, share links.
- Senior: login, bid:place, own budget and team, public state; other budgets only if the admin toggle allows.
- Junior/spectator: login, public state only; any write -> FORBIDDEN plus audit row.
- Unauthenticated: login and Public Results (token) only.

## Checklist
1. Role check in the handler. 2. Query scoped by event_id (practice never mixes with live). 3. Response built from a projection, not a raw row. 4. Hidden fields absent (budgets when hidden, queue when hidden). 5. Login codes and tokens never logged. 6. CSV export escapes cells starting with = + - @.
## Share page allow-list
Name, team, price only. Unguessable token, hashed at rest, revocable, noindex, no bid history, no email, no branch or bio.
## Test template
For each role and each event/route: attempt allowed and forbidden calls; assert status or FORBIDDEN and that forbidden attempts are in audit_log.
