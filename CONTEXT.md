# Project Context & Progress Log

**Repository:** https://github.com/prakharahuja12/bidding-app
**Branch:** `main`
**Current Milestone:** M3 Auction core (server) (Next task: T3.1)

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

## Next Up
- Start **M3 Auction Core (T3.1–T3.7)**: state machine + restart rehydration, queue builder, serial bid pipeline with row locks & `clientBidId` idempotency, timer + anti-sniping + pause/resume, atomic sale finalization, per-role projections/rooms, rate limiting, and `pnpm test:sim` (10,000 randomized concurrent-bid simulations).
