# One line per resolved error: symptom -> fix. Check before debugging; append after fixing.
- `typescript-eslint@8.75.0` fails with `does not support TS 7.0` (`>=4.8.4 <6.1.0`) -> pin `typescript@6.0.3` across workspace.
- pnpm 12 blocks `esbuild`/`sharp` lifecycle scripts (`ERR_PNPM_IGNORED_BUILDS`) -> add `allowBuilds` in `pnpm-workspace.yaml`.
- PGlite cold WASM init can exceed Vitest default 5s timeout -> set `testTimeout: 15000` in `apps/server/vitest.config.ts`.
- Custom Drizzle SQL migrations with multiple statements fail with `cannot insert multiple commands into a prepared statement` -> separate statements with `--> statement-breakpoint`.
- `next/font/google` fails in offline/sandboxed `next build` -> use CSS `font-family` stack with `system-ui` fallback in `tokens.css`.
- `@fastify/cors` defaults `methods` to `GET,HEAD,POST` (blocking `PUT`/`PATCH` in browser CORS preflight) -> explicitly pass `methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]`.
