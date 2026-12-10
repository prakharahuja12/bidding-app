---
name: team-auction-conventions
description: Use any time you write or change code in this repo. Defines folder layout, naming, error format, file size limits, and where shared logic lives. Use it before creating a new file or module so nothing is duplicated.
---
# Team Auction conventions
- Layout: apps/web, apps/server (src/http, socket, auction, db, audit, exports), packages/shared (contracts, rules, schemas), tests/{e2e,load,chaos,security,fixtures}. Update PROJECT_MAP.md when structure changes.
- Shared logic (rules, contracts, zod schemas) lives only in packages/shared. Never duplicate types between web and server.
- TypeScript strict; no `any`; zod-validate every external input (HTTP body, socket payload, CSV row).
- Names: files kebab-case; types PascalCase; reject codes and event names exactly as in the realtime-protocol skill.
- Points are integers. Timestamps are UTC ISO strings or timestamptz.
- Errors: server returns {code, message}; UI maps codes to the plain-language strings in the design.
- File size: keep modules under about 300 lines; split by responsibility.
- One concern per commit; commit message starts with task ID (for example T3.3).
- Every new feature maps to a requirement ID (R1-R25); put it in the commit or PR description.
