import { CLIENT_EVENTS, SERVER_EVENTS } from "@team-auction/shared";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { io as ioClient, type Socket } from "socket.io-client";
import { buildLotQueue } from "../auction/queue.js";
import { finalizeLot, openNextLot } from "../auction/sales.js";
import * as schema from "../db/schema.js";
import { generateLoginCode, hashLoginCode } from "../http/auth-crypto.js";
import { SlidingWindowRateLimiter } from "../http/rate-limit.js";
import { buildServer } from "../index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx]!;
}

async function runLoadTest() {
  const { app, db } = await buildServer({
    usePglite: true,
    loginLimiter: new SlidingWindowRateLimiter(1000, 60_000),
    bidLimiter: new SlidingWindowRateLimiter(100, 1000),
  });
  await migrate(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const addr = app.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 4000;
  const baseUrl = `http://127.0.0.1:${port}`;

  const [event] = await db.insert(schema.events).values({ name: "Load Event", mode: "live" }).returning();
  const eventId = event!.id;

  const [rank] = await db
    .insert(schema.ranks)
    .values({ eventId, code: "P1", displayLabel: "Tier 1", baseValue: 10, increment: 5, sort: 1 })
    .returning();

  const [admin] = await db
    .insert(schema.users)
    .values({ eventId, role: "admin", name: "Admin", codeHash: hashLoginCode(generateLoginCode()) })
    .returning();

  const login = async (code: string) => {
    const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { code } });
    return res.json<{ token: string }>().token;
  };

  // Seed 20 bidders
  const bidderTokens: string[] = [];
  for (let i = 0; i < 20; i++) {
    const code = generateLoginCode();
    const [u] = await db
      .insert(schema.users)
      .values({ eventId, role: "senior", name: `Bidder ${i}`, codeHash: hashLoginCode(code) })
      .returning();
    await db.insert(schema.teams).values({
      eventId,
      seniorId: u!.id,
      capacity: 5,
      budgetInitial: 500,
      budgetRemaining: 500,
    });
    bidderTokens.push(await login(code));
  }

  // Seed 25 juniors for lots + 250 spectators
  for (let i = 0; i < 25; i++) {
    const [j] = await db.insert(schema.users).values({ eventId, role: "junior", name: `Junior ${i}` }).returning();
    await db.insert(schema.juniors).values({ userId: j!.id, eventId, rankId: rank!.id });
  }
  const builtLots = await buildLotQueue(db, eventId, { mode: "RANK_TOP_DOWN" });

  const spectatorTokens: string[] = [];
  for (let i = 0; i < 250; i++) {
    const code = generateLoginCode();
    await db
      .insert(schema.users)
      .values({ eventId, role: "junior", name: `Spectator ${i}`, codeHash: hashLoginCode(code) });
    spectatorTokens.push(await login(code));
  }

  const connectClient = (token: string) =>
    new Promise<Socket>((resolve, reject) => {
      const s = ioClient(baseUrl, { auth: { token }, transports: ["websocket"] });
      s.once("connect", () => resolve(s));
      s.once("connect_error", reject);
    });

  // Ramp to 250 spectators and 20 bidders in batches of 25
  const spectators: Socket[] = [];
  for (let i = 0; i < spectatorTokens.length; i += 25) {
    const batch = await Promise.all(spectatorTokens.slice(i, i + 25).map(connectClient));
    spectators.push(...batch);
  }
  const bidders = await Promise.all(bidderTokens.map(connectClient));
  const probeSpectator = spectators[0]!;

  const latenciesMs: number[] = [];
  let errors = 0;

  for (let i = 0; i < Math.min(10, builtLots.length); i++) {
    const opened = await openNextLot(db, eventId, { id: admin!.id, role: "admin" });
    if (!opened) break;

    for (let b = 0; b < 3; b++) {
      const bidder = bidders[(i + b) % bidders.length]!;
      const amount = 10 + b * 5;
      const t0 = performance.now();

      await new Promise<void>((resolve) => {
        const onAccepted = (p: { lotId: string; amount: number }) => {
          if (p.lotId === opened.lotId && p.amount === amount) {
            latenciesMs.push(performance.now() - t0);
            probeSpectator.off(SERVER_EVENTS.BID_ACCEPTED, onAccepted);
            resolve();
          }
        };
        probeSpectator.on(SERVER_EVENTS.BID_ACCEPTED, onAccepted);
        bidder.emit(CLIENT_EVENTS.BID_PLACE, {
          lotId: opened.lotId,
          amount,
          clientBidId: `load-${i}-${b}`,
        });
        setTimeout(() => {
          probeSpectator.off(SERVER_EVENTS.BID_ACCEPTED, onAccepted);
          errors++;
          resolve();
        }, 3000);
      });
    }

    await finalizeLot(db, eventId, opened.lotId);
  }

  latenciesMs.sort((a, b) => a - b);
  const p50 = percentile(latenciesMs, 50).toFixed(1);
  const p95 = percentile(latenciesMs, 95).toFixed(1);
  const p99 = percentile(latenciesMs, 99).toFixed(1);

  for (const s of [...spectators, ...bidders]) {
    s.disconnect();
  }
  await app.close();

  console.log(
    `G2 Load Test (250 spectators, 20 bidders): samples=${latenciesMs.length}, p50=${p50}ms, p95=${p95}ms, p99=${p99}ms, errors=${errors}`,
  );

  if (Number(p95) >= 1000 || errors > 0) {
    process.exitCode = 1;
  }
}

void runLoadTest();
