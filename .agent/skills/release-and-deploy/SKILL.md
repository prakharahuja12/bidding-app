---
name: release-and-deploy
description: Use when preparing CI, a production build, deployment, environment variables, or the pre-event smoke test. Use before any deploy step; deployment always needs user approval.
---
# Release and deploy
- Hosting target is an open question; confirm with the user and check that the host supports long-lived WebSocket connections and a single always-on server instance.
- Web and server on one origin (reverse proxy) so cookies and WebSockets work; verify proxy WebSocket upgrade settings in the host docs.
- Env vars from .env.example only; never commit secrets; rotate SESSION_SECRET per event.
- CI: lint, typecheck, unit; nightly or manual: test:int, test:sim, test:e2e.
- Pre-event: run the /rehearsal workflow on the deployed instance, then smoke test login and one practice lot. Keep a database backup before the event.
- Rollback: redeploy the previous tag; never roll back a migration that dropped data without a backup.
