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

## Deploy to Render
1. Push your repository to GitHub (`prakharahuja12/bidding-app`).
2. In Render, click **New + → Blueprint**, select `prakharahuja12/bidding-app`, and deploy `render.yaml`.
3. Once both services are created, verify `WEB_ORIGIN` on `team-auction-server` and `NEXT_PUBLIC_SERVER_URL` on `team-auction-web` match the exact `.onrender.com` URLs (trigger a manual redeploy of `team-auction-web` if `NEXT_PUBLIC_SERVER_URL` changed, since Next.js inlines `NEXT_PUBLIC_*` at build time).
4. Open the `team-auction-server` **Shell** tab in Render and run:
   ```bash
   pnpm seed:admin
   ```
   Copy the printed 10-character admin login code and sign in on your `team-auction-web` URL.
   *(Tip: upgrade `team-auction-server` from `free` to `starter` before event day so the server stays always-on with no spin-down.)*
