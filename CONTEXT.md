# Project Context & Progress Log

**Repository:** https://github.com/prakharahuja12/bidding-app
**Branch:** `main`
**Current Milestone:** M0–M8 Complete (All milestones implemented and verified)

## Completed Steps

### Step 1 — Git Repository Setup & Context Tracking (2026-12-10)
- Initialized local git repository on branch `main`.
- Added remote `origin` pointing to `https://github.com/prakharahuja12/bidding-app.git`.
- Created `.gitignore` to exclude `node_modules/`, build outputs, `.env` files, logs, and OS/editor artifacts.
- Created `CONTEXT.md` to maintain a running log of every completed step.
- Committed and pushed initial project files (`.agent/`, `01-antigravity-pack.md`, `02-frontend-design-brief.md`, `DECISIONS.md`, `LESSONS.md`, `PROJECT_MAP.md`, `README.md`, `STATE.md`, `.gitignore`, `CONTEXT.md`) to `origin/main`.

### Step 2 — Implementation Plan & Task List Drafted (2026-12-10)
- Read `01-antigravity-pack.md` (Part A & Part B4–B6), `.agent/rules/project-rules.md`, and `LESSONS.md`.
- Checked local toolchain: Node `v24.22.1`, pnpm `12.16.1` (`docker` not installed).
- Created `implementation_plan.md` and `task.md` artifacts covering M0–M8; awaiting user approval and Postgres `DATABASE_URL` preference before writing code.

### Step 3 — M0 Bootstrap Completed (2026-12-10)
- **T0.1:** Scaffolded `pnpm` workspace (`packages/shared`, `apps/server`, `apps/web`), strict `tsconfig.base.json`, ESLint (`eslint.config.mjs`), Prettier (`.prettierrc`), Vitest, and `pnpm check` (`lint && typecheck && test`). Pinned exact registry versions (noting `typescript@6.0.3` for `typescript-eslint@8.75.0` compatibility).
- **T0.2:** Configured Drizzle (`apps/server/drizzle.config.ts`, `src/db/schema.ts` with `events` table, generated `drizzle/0000_glossy_moon_knight.sql`), DB client supporting PostgreSQL (`postgres`) and `PGlite` (`USE_PGLITE=true`), Fastify + Socket.IO server (`apps/server/src/index.ts`), and minimal Next.js hello-stack page (`apps/web/app/page.tsx`) displaying live Socket.IO + DB time.
- **T0.3:** Added `.github/workflows/ci.yml`, `.env.example`, updated `README.md`, `STATE.md`, and `LESSONS.md`.
- Verified `pnpm check` (lint + typecheck + 4 unit/smoke tests) and `pnpm build` (including Next.js 16.5.1 production build) all pass.

### Step 4 — M1 Contracts, Schema, Rules Engine Completed (2026-12-10)
- **T1.1:** Frozen shared contracts in `packages/shared/src/contracts/` (`enums.ts`, `settings.ts`, `events.ts`, `index.ts`) and CSV schemas in `packages/shared/src/schemas/csv.ts`.
- **T1.2:** Created full 10-table Drizzle schema in `apps/server/src/db/schema.ts` with `CHECK (budget_remaining >= 0)`, partial unique index `sales_active_junior_uidx`, bid idempotency unique index `bids_idempotency_uidx`, and append-only `audit_log` trigger (`0001_jazzy_ben_parker.sql`, `0002_audit_log_append_only.sql`). Added seed fixtures (`tests/fixtures/juniors-25.csv`, `tests/fixtures/seniors-5.csv`) and invariant tests (`apps/server/src/db/schema.test.ts`).
- **T1.3:** Implemented pure rules engine in `packages/shared/src/rules/` (`maxBid`, `minNextBid`, `validateBid`, `feasibility`, `budgetBand`) with unit tests and `fast-check` property tests (`rules.test.ts`).
- **T1.4:** Built mock server (`apps/server/src/mock/server.ts`, `fixtures.ts`, `server.test.ts`) serving per-role `StateSnapshot` payloads over HTTP and Socket.IO.
- Verified `pnpm check` passes all lint, typecheck, and 13 unit/integration tests across all packages.

### Step 5 — M2 Auth & Setup Completed (2026-12-10)
- **T2.1:** Implemented 10-char unambiguous login code generation, HMAC-SHA256 code hashing, signed session tokens/cookies, login rate limiting, code revocation & reissuance (invalidating active sessions and disconnecting live sockets), and printable CSV export (`apps/server/src/http/auth.ts`, `auth-crypto.ts`, `rate-limit.ts`, `exports/csv.ts`).
- **T2.2:** Added HTTP `requireRole` guard (`auth-guard.ts`) and per-event Socket.IO `authorizeSocketEvent` guard (`socket/guard.ts`), logging forbidden attempts to `audit_log`.
- **T2.3:** Implemented CSV import (`apps/server/src/http/import.ts`) using `csv-parse` with pre-save validation reports (duplicates, missing/unknown ranks, invalid budgets) and transactional commit.
- **T2.4–T2.6:** Implemented ranks/settings CRUD (`settings.ts`, hiding internal `P1`/`P2` codes on `/api/ranks`), team config & feasibility (`teams.ts`), and budget calculator (`budget.ts`).
- Verified `pnpm check` passes all lint, typecheck, and 18 tests across all packages (`apps/server/src/http/m2.test.ts` covers T2.1–T2.6).

### Step 6 — M3 Auction Core (Server) Completed (2026-12-10)
- **T3.1 & T3.2:** Implemented auction & lot state machine (`apps/server/src/auction/machine.ts`), per-event async serial queue (`serial-queue.ts`), and deterministic seeded queue builder with skip/defer/reorder (`queue.ts`).
- **T3.3 & T3.5:** Implemented serial transactional bid pipeline (`bids.ts`) with row locks, monotonic `seq`, `clientBidId` idempotency, anti-sniping extension, and atomic sale/unsold finalization (`sales.ts`).
- **T3.4:** Implemented `AuctionTimerManager` (`timer.ts`) with injectable clock, anti-snipe re-arming, pause/resume preserving remaining ms, and boot rehydration.
- **T3.6 & T3.7:** Implemented per-role `buildStateSnapshot` projections (`projections.ts`), Socket.IO rooms (`socket/rooms.ts`), and rate-limited `bid:place` + `state:request` handlers (`socket/auction-handlers.ts`).
- **Verification:** `pnpm check` passed all lint, typecheck, and 24 tests (`7` shared, `1` web, `16` server including `m3.test.ts`), and `pnpm test:sim` passed 10,000 randomized concurrent-bid runs (2,500,000 bids, 175,591 sales, 0 violations).

### Step 7 — M4 Clients Completed (2026-12-10)
- **T4.1:** Created `apps/web/src/styles/tokens.css` (dark/light theme tokens, 12-team palette, spacing/radius/motion tokens, `prefers-reduced-motion` overrides from `02-frontend-design-brief.md`), `apps/web/app/globals.css`, and `apps/web/src/components/AuctionPrimitives.tsx` (`ConnectionPill`, `TierBadge`, `HammerLine`, `LotStage`, `TeamSeatCard`, `PointsOnlyFooter`).
- **T4.5:** Implemented `apps/web/src/net/useAuctionClient.ts` and `clock.ts` (snapshot-first reconnect, version-gap recovery, server clock offset math verified with +5 min skew test in `clock.test.ts`, immediate offline bid rejection without queuing, jittered backoff).
- **T4.2–T4.4 & T4.6:** Built Login (`app/page.tsx`), Waiting Room (`app/waiting/page.tsx`), Bid Screen & My Team Sheet (`app/bid/page.tsx`), Live View & Teams Board (`app/live/page.tsx`), and PWA manifest/icon (`public/manifest.webmanifest`, `public/icon.svg`).
- Verified `pnpm build` (Next.js 16.5.1 static/app routes `/`, `/waiting`, `/bid`, `/live`) and `pnpm check` (all 26 tests green).

### Step 8 — M5 Admin Completed (2026-12-10)
- **T5.3–T5.5:** Implemented atomic undo last sale (`apps/server/src/auction/undo.ts`, refused during live `BIDDING`, refunds exact price, voids sale, requeues lot), admin override bid & manual assignment (`override.ts`, enforcing reserve rule & team capacity), and unsold pool processor (`unsold.ts`, supporting round 2 at 50% base, random draw, and manual assignment fallback).
- **T5.2:** Added live admin control module (`admin.ts`) and HTTP endpoints + per-role snapshot broadcasts (`http/admin-live.ts`: `/api/admin/monitor`, `start`, `next`, `pause`, `resume`, `end`, `undo`, `override`, `assign`, `unsold`).
- **T5.1 & T5.6:** Built light-theme Admin Setup Hub (`apps/web/app/admin/setup/page.tsx`) and Admin Console + Real-Time Monitor (`apps/web/app/admin/console/page.tsx`).
- Verified `pnpm check` passes all lint, typecheck, and 28 tests (`7` shared, `3` web, `18` server including `m5.test.ts`).

### Step 9 — M6 Audit & Results Completed (2026-12-10)
- **T6.1:** Implemented audit log API & injection-safe CSV export (`apps/server/src/http/audit.ts`) and Audit Log viewer (`apps/web/app/audit/page.tsx`).
- **T6.2:** Implemented results calculation, CSV export, and `pdfkit` PDF export matching DB totals (`apps/server/src/exports/results.ts`, `http/results.ts`), revocable share tokens (`/api/public/results/:token` with `X-Robots-Tag: noindex, nofollow` and strict PII allow-list), Big Screen (`apps/web/app/big-screen/page.tsx`), Results page (`apps/web/app/results/page.tsx`), and Public Results page (`apps/web/app/share/[token]/page.tsx`).
- Verified `pnpm check` (30 tests across all packages including `m6.test.ts`) and `pnpm build` (all 11 Next.js routes).

### Step 10 — M7 Practice & Hardening Completed (2026-12-10)
- **T7.1:** Implemented isolated practice event creation (`/api/admin/practice/create`) and typed-confirmation event reset (`/api/admin/event/reset`) in `apps/server/src/http/practice.ts`.
- **T7.2:** Added security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`) in `apps/server/src/index.ts`, plus full role × route matrix & practice isolation tests in `apps/server/src/security/m7.test.ts`.
- **T7.3:** Added design token hygiene & `PointsOnlyFooter` verification tests in `apps/web/src/tokens.test.ts`.
- Verified `pnpm check` passes all lint, typecheck, and 34 tests (`7` shared, `5` web, `22` server).

### Step 11 — M8 Load, Chaos & Rehearsal Completed (2026-12-10)
- **T8.1 (G2):** Built Socket.IO load test (`apps/server/src/load/load-test.ts`, `pnpm test:load`) ramping to 250 spectators + 20 bidders; measured `p50=14.3ms`, `p95=28.4ms`, `p99=38.7ms`, `errors=0` (well under 1 s target).
- **T8.2 (G3):** Built chaos tests (`apps/server/src/chaos/m8.test.ts`) verifying 50-client reconnect storm (`< 2s`), concurrent double-submit `clientBidId` idempotency, and mid-lot restart recovery (`10s` remaining).
- **T8.3 (G4):** Built end-to-end dry-run rehearsal test (5 seniors, 25 juniors, 3 ranks via HTTP APIs through results & totals verification).
- **All Milestones Complete:** `pnpm check` (36 tests), `pnpm test:sim` (10,000 runs, 0 violations), `pnpm test:load` (250 spectators + 20 bidders), and `pnpm build` (all 11 Next.js routes) all pass.

### Step 12 — Root `.env` Loading & `seed:admin` Script (2026-12-10)
- Updated `apps/server/drizzle.config.ts` and `apps/server/src/index.ts` to load root `.env` automatically via `process.loadEnvFile`.
- Added `apps/server/src/db/seed-admin.ts` (`pnpm seed:admin`) to create an initial live event, default ranks (`Tier 1`/`Tier 2`/`Tier 3`), and print an admin login code.

### Step 14 — Figma Design Sync (2026-12-10)
- Connected to Figma file `xRfbBjkbHVZ57GjLs3zJLi` via Figma MCP (`get_metadata`, `get_design_context`) and synced the frontend UI:
  - Added Figma surface/sidebar/mint tokens to `apps/web/src/styles/tokens.css`.
  - Created `apps/web/src/components/AdminShell.tsx` (220px dark `#151922` operator sidebar + light `#F7F8FB` workspace).
  - Updated Login (`app/page.tsx`), Waiting Room (`app/waiting/page.tsx`), Bid Screen & My Team Sheet (`app/bid/page.tsx`), Live View & Teams Board (`app/live/page.tsx`), Big Screen (`app/big-screen/page.tsx`), Admin Console (`app/admin/console/page.tsx`), Admin Setup Hub (`app/admin/setup/page.tsx`), Audit Log (`app/audit/page.tsx`), and Results (`app/results/page.tsx`).
- Verified `pnpm check` passes all lint, typecheck, and 36 tests (including `tokens.test.ts` confirming zero hard-coded hex colors outside `tokens.css`).

### Step 15 — Render Deployment Blueprint (2026-12-10)
- Added `render.yaml` Blueprint (`team-auction-db` PostgreSQL, `team-auction-server` Node + WebSockets, `team-auction-web` Next.js).
- Added production `start` script to `apps/server/package.json` (`node dist/index.js`), updated `apps/web/package.json` `start` (`next start` so `PORT` is respected), added multi-origin `WEB_ORIGIN` CORS support (`apps/server/src/index.ts`), and `SameSite=None; Secure` cookies in production (`apps/server/src/http/auth.ts`).
- Documented Render deploy & `pnpm seed:admin` steps in `README.md`.

### Step 16 — `ADMIN_BOOTSTRAP_CODE` Startup Seeding (2026-12-10)
- Added `ensureBootstrapAdmin` (`apps/server/src/db/bootstrap.ts`) called on server startup so free-tier Render deployments without Shell access can seed the initial event, default tiers, and admin code via the `ADMIN_BOOTSTRAP_CODE` environment variable.

### Step 17 — Full Setup Hub Tabs Implemented (2026-12-10)
- Updated `apps/web/app/admin/setup/page.tsx` so all 6 Setup Hub tabs (`participants`, `ranks`, `teams`, `budget`, `settings`, `codes`) render dedicated interactive panels wired to `/api/admin/*` endpoints with error handling.
- Verified `pnpm check` passes all lint, typecheck, and 36 tests.

### Step 18 — Add Junior/Senior by Name & Friendly "Add" Labels (2026-12-10)
- Added `POST /api/admin/juniors` and `POST /api/admin/seniors` in `apps/server/src/http/import.ts` so juniors and seniors can be added directly by typing a name.
- Updated `apps/web/app/admin/setup/page.tsx` with dedicated **Add Junior** and **Add Senior** forms, support for headerless plain-name lists in Bulk Add, an Added Participants preview, and replaced "Import" labels with user-friendly "Add" wording.
- Verified `pnpm check` passes all lint, typecheck, and 37 tests (`apps/server/src/http/m2.test.ts` covers single-add endpoints).

### Step 19 — Server-Side Headerless Name List Support (2026-12-10)
- Updated `parseCsvRecords` in `apps/server/src/http/import.ts` so headerless plain-name lists (without `name,rank` or `name,budget` headers) are automatically normalized on the server instead of returning `0` imported rows.
- Added test coverage in `apps/server/src/http/m2.test.ts` and verified `pnpm check` passes all 37 tests.

### Step 20 — Allow `PUT` & `PATCH` in CORS Preflight (2026-12-10)
- Updated `@fastify/cors` in `apps/server/src/index.ts` to explicitly allow `PUT`, `PATCH`, `DELETE`, and `OPTIONS` methods (fixing `"Unable to reach the auction server."` on Teams, Ranks, and Settings updates).
- Logged finding in `LESSONS.md`.

### Step 21 — Cross-Tab Session Persistence & 401 Recovery (2026-12-11)
- Updated `apps/web/src/net/session.ts` to store session in `localStorage` (with `sessionStorage` fallback) so opening Setup Hub or other routes in new tabs preserves login.
- Added `credentials: "include"` and automatic `401` session-clear + redirect to `/` in `apps/web/app/admin/setup/page.tsx`.
- Verified `pnpm check` passes all 37 tests.

### Step 22 — Sync Bootstrap Admin Login Code on Startup (2026-12-11)
- Updated `ensureBootstrapAdmin` in `apps/server/src/db/bootstrap.ts` so that when `ADMIN_BOOTSTRAP_CODE` is configured and an admin user already exists, it updates `codeHash` and clears `codeRevokedAt` on startup (preventing `"Invalid or revoked login code."` if `SESSION_SECRET` or `ADMIN_BOOTSTRAP_CODE` changed after initial database seeding).
- Verified `pnpm --filter @team-auction/server typecheck; pnpm lint` passes.

### Step 23 — Permanent Login Code Normalization & Self-Healing Bootstrap (2026-12-11)
- Fixed `apps/web/app/page.tsx` to preserve non-alphanumeric characters (such as `-` and `_`) via `code.trim().toUpperCase()` instead of stripping them before login.
- Scoped `ensureBootstrapAdmin` in `apps/server/src/db/bootstrap.ts` to the live `eventId` so practice-event admins can never shadow the live admin.
- Added constant-time `ADMIN_BOOTSTRAP_CODE` fallback self-healing in `apps/server/src/http/auth.ts` (`POST /api/auth/login`) so logging in with `ADMIN_BOOTSTRAP_CODE` automatically re-syncs the live `Event Admin` row if needed.
- Verified `pnpm check` passes lint, typecheck, and all 37 tests.

## Next Up
- Deploy to target hosting environment with managed PostgreSQL (`DATABASE_URL`) and run `pnpm db:migrate` when ready for production.
