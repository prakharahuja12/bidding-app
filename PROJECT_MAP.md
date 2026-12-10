# Project map (read first; update when structure changes)
apps/web/        Next.js PWA. Screens: Login, Waiting Room, Bid Screen, My Team Sheet, Live View, Teams Board, Admin*, Big Screen, Results, Public Results
apps/server/     src/http (REST: auth, import, settings, exports) · src/socket (events, guard, rooms, limits) · src/auction (machine, bids, timer, sales, undo, override, unsold, projections, practice) · src/db · src/audit · src/exports
packages/shared/ contracts (events, codes) · rules (maxBid, minNextBid, validateBid, feasibility, budgetBand, suggestSplit) · schemas (zod, csv)
tests/           e2e · load · chaos · security · fixtures (juniors-25.csv, seniors-5.csv)
.agent/          rules · workflows · skills
Entry points: apps/server/src/index.ts · apps/web/app/layout.tsx
