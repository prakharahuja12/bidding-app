# Team Auction

Live, mobile-first, points-only auction platform where college seniors bid on juniors to form teams.

> **Points only. Never real money.**

## Workspace Layout
- `apps/web`: Next.js (App Router) PWA
- `apps/server`: Fastify + Socket.IO + Drizzle ORM (PostgreSQL)
- `packages/shared`: Shared Zod contracts and pure rules engine
- `CONTEXT.md`: Running log of completed steps

## Prerequisites
- Node.js `>=22`
- `pnpm` `>=10`
- PostgreSQL 16+ (or set `USE_PGLITE=true` for local/test in-memory Postgres)

## Setup & Run
1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and `SESSION_SECRET`.
3. Generate and apply database migrations:
   ```bash
   pnpm db:generate
   pnpm db:migrate
   ```
4. Build shared package and run checks:
   ```bash
   pnpm --filter @team-auction/shared build
   pnpm check
   ```
5. Start development servers (`web` on `:3000`, `server` on `:4000`):
   ```bash
   pnpm dev
   ```
