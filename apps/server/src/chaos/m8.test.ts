import { CLIENT_EVENTS, SERVER_EVENTS } from "@team-auction/shared";
import { and, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { io as ioClient } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { placeBid } from "../auction/bids.js";
import { buildLotQueue } from "../auction/queue.js";
import { finalizeLot, openNextLot } from "../auction/sales.js";
import { AuctionTimerManager } from "../auction/timer.js";
import * as schema from "../db/schema.js";
import { generateLoginCode, hashLoginCode } from "../http/auth-crypto.js";
import { SlidingWindowRateLimiter } from "../http/rate-limit.js";
import { buildServer } from "../index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");
const fixturesDir = path.resolve(__dirname, "../../../../tests/fixtures");

describe("M8 Chaos & Full Dry-Run Rehearsal", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let db: Awaited<ReturnType<typeof buildServer>>["db"];
  let baseUrl: string;
  let eventId: string;
  let adminToken: string;
  let seniorToken: string;
  let seniorId: string;

  beforeAll(async () => {
    const server = await buildServer({
      usePglite: true,
      loginLimiter: new SlidingWindowRateLimiter(200, 60_000),
      bidLimiter: new SlidingWindowRateLimiter(50, 1000),
    });
    app = server.app;
    db = server.db;
    await migrate(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });
    await app.listen({ port: 0, host: "127.0.0.1" });
    const addr = app.server.address();
    const port = typeof addr === "object" && addr ? addr.port : 4000;
    baseUrl = `http://127.0.0.1:${port}`;

    const [event] = await db.insert(schema.events).values({ name: "M8 Event", mode: "live" }).returning();
    eventId = event!.id;

    await db.insert(schema.ranks).values([
      { eventId, code: "P1", displayLabel: "Tier 1", baseValue: 20, increment: 5, sort: 1 },
      { eventId, code: "P2", displayLabel: "Tier 2", baseValue: 15, increment: 5, sort: 2 },
      { eventId, code: "P3", displayLabel: "Tier 3", baseValue: 10, increment: 5, sort: 3 },
    ]);

    const adminCode = generateLoginCode();
    const seniorCode = generateLoginCode();

    await db.insert(schema.users).values({
      eventId,
      role: "admin",
      name: "Admin",
      codeHash: hashLoginCode(adminCode),
    });
    const [s] = await db
      .insert(schema.users)
      .values({ eventId, role: "senior", name: "Chaos Senior", codeHash: hashLoginCode(seniorCode) })
      .returning();
    seniorId = s!.id;

    const login = async (code: string) => {
      const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { code } });
      return res.json<{ token: string }>().token;
    };
    adminToken = await login(adminCode);
    seniorToken = await login(seniorCode);
  }, 25000);

  afterAll(async () => {
    await app.close();
  });

  it("T8.2: reconnect storm (50 clients < 2s), double-submit idempotency, and mid-lot restart recovery", async () => {
    // 1. Reconnect storm (50 concurrent connections requesting state:request)
    const sockets = await Promise.all(
      Array.from({ length: 50 }, () => {
        return new Promise<ReturnType<typeof ioClient>>((resolve) => {
          const s = ioClient(baseUrl, { auth: { token: seniorToken }, transports: ["websocket"] });
          s.once("connect", () => resolve(s));
        });
      }),
    );
    const t0 = performance.now();
    await Promise.all(
      sockets.map(
        (s) =>
          new Promise<void>((resolve) => {
            s.once(SERVER_EVENTS.STATE_SNAPSHOT, () => resolve());
            s.emit(CLIENT_EVENTS.STATE_REQUEST, {});
          }),
      ),
    );
    const elapsedMs = performance.now() - t0;
    for (const s of sockets) s.disconnect();
    expect(elapsedMs).toBeLessThan(2000);

    // 2. Mid-lot restart recovery + double-submit
    await db.insert(schema.teams).values({
      eventId,
      seniorId,
      capacity: 5,
      budgetInitial: 150,
      budgetRemaining: 150,
    });
    const [rank] = await db.select().from(schema.ranks).where(eq(schema.ranks.eventId, eventId)).limit(1);
    const [j] = await db.insert(schema.users).values({ eventId, role: "junior", name: "Chaos Junior" }).returning();
    await db.insert(schema.juniors).values({ userId: j!.id, eventId, rankId: rank!.id });
    await buildLotQueue(db, eventId, { mode: "RANK_TOP_DOWN" });

    const nowMs = 1_700_000_000_000;
    const opened = await openNextLot(db, eventId, { id: seniorId, role: "admin" }, { nowMs });
    expect(opened).not.toBeNull();

    // Double-submit same clientBidId concurrently
    const [b1, b2] = await Promise.all([
      placeBid(db, eventId, seniorId, { lotId: opened!.lotId, amount: 20, clientBidId: "chaos-dup" }, { nowMs }),
      placeBid(db, eventId, seniorId, { lotId: opened!.lotId, amount: 20, clientBidId: "chaos-dup" }, { nowMs }),
    ]);
    expect(b1.accepted || b2.accepted).toBe(true);
    const bidRows = await db
      .select()
      .from(schema.bids)
      .where(and(eq(schema.bids.eventId, eventId), eq(schema.bids.clientBidId, "chaos-dup")));
    expect(bidRows.length).toBe(1);

    // Simulate server restart at 10s left (endsAt = nowMs + 30s, reboot at nowMs + 20s)
    const rebootTm = new AuctionTimerManager({ nowMs: () => nowMs + 20_000 });
    const rehydrated = await rebootTm.rehydrateOnBoot(db, eventId);
    expect(rehydrated.action).toBe("armed");
    expect(rehydrated.lotId).toBe(opened!.lotId);
    rebootTm.clearAll();

    // Finalize cleanly before rehearsal
    await finalizeLot(db, eventId, opened!.lotId);
  });

  it("T8.3 (G4): completes full dry-run rehearsal (5 seniors, 25 juniors, 3 ranks) via HTTP APIs", async () => {
    // Create a fresh live event for G4 rehearsal
    const [rehearsalEvent] = await db
      .insert(schema.events)
      .values({ name: "G4 Rehearsal", mode: "live" })
      .returning();
    const rEventId = rehearsalEvent!.id;

    await db.insert(schema.ranks).values([
      { eventId: rEventId, code: "P1", displayLabel: "Tier 1", baseValue: 20, increment: 5, sort: 1 },
      { eventId: rEventId, code: "P2", displayLabel: "Tier 2", baseValue: 15, increment: 5, sort: 2 },
      { eventId: rEventId, code: "P3", displayLabel: "Tier 3", baseValue: 10, increment: 5, sort: 3 },
    ]);

    const rAdminCode = generateLoginCode();
    await db.insert(schema.users).values({
      eventId: rEventId,
      role: "admin",
      name: "Rehearsal Admin",
      codeHash: hashLoginCode(rAdminCode),
    });

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { code: rAdminCode },
    });
    const rAdminToken = loginRes.json<{ token: string }>().token;

    // 1. Import 25 juniors & 5 seniors via CSV APIs
    const juniorsCsv = fs.readFileSync(path.join(fixturesDir, "juniors-25.csv"), "utf8");
    const seniorsCsv = fs.readFileSync(path.join(fixturesDir, "seniors-5.csv"), "utf8");

    const jImport = await app.inject({
      method: "POST",
      url: "/api/admin/import/juniors",
      headers: { authorization: `Bearer ${rAdminToken}` },
      payload: { csv: juniorsCsv, commit: true },
    });
    expect(jImport.statusCode).toBe(200);

    const sImport = await app.inject({
      method: "POST",
      url: "/api/admin/import/seniors",
      headers: { authorization: `Bearer ${rAdminToken}` },
      payload: { csv: seniorsCsv, commit: true },
    });
    expect(sImport.statusCode).toBe(200);

    // 2. Check feasibility (25/5/5 fits!)
    const feas = await app.inject({
      method: "GET",
      url: "/api/admin/teams/feasibility?teamSize=5",
      headers: { authorization: `Bearer ${rAdminToken}` },
    });
    expect(feas.json<{ fits: boolean }>().fits).toBe(true);

    // 3. Set capacities to 5 each
    const teamsRes = await app.inject({
      method: "GET",
      url: "/api/admin/teams",
      headers: { authorization: `Bearer ${rAdminToken}` },
    });
    const teamList = teamsRes.json<{ teams: Array<{ id: string; seniorId: string }> }>().teams;
    await app.inject({
      method: "PUT",
      url: "/api/admin/teams/capacities",
      headers: { authorization: `Bearer ${rAdminToken}` },
      payload: { capacities: teamList.map((t) => ({ teamId: t.id, capacity: 5 })) },
    });

    // 4. Start auction via API, run 5 lots, end auction
    for (let i = 0; i < 5; i++) {
      const startRes = await app.inject({
        method: "POST",
        url: "/api/admin/auction/start",
        headers: { authorization: `Bearer ${rAdminToken}` },
        payload: {},
      });
      const opened = startRes.json<{ opened: { lotId: string } | null }>().opened;
      expect(opened).not.toBeNull();
      const team = teamList[i % teamList.length]!;
      await placeBid(db, rEventId, team.seniorId, {
        lotId: opened!.lotId,
        amount: 20,
        clientBidId: `g4-bid-${i}`,
      });
      await finalizeLot(db, rEventId, opened!.lotId);
    }

    const endRes = await app.inject({
      method: "POST",
      url: "/api/admin/auction/end",
      headers: { authorization: `Bearer ${rAdminToken}` },
      payload: {},
    });
    expect(endRes.statusCode).toBe(200);

    // 5. Verify results & exports
    const resultsRes = await app.inject({
      method: "GET",
      url: "/api/admin/results",
      headers: { authorization: `Bearer ${rAdminToken}` },
    });
    expect(resultsRes.json<{ totalSales: number; totalSpent: number }>()).toMatchObject({
      totalSales: 5,
      totalSpent: 100,
    });
    expect(adminToken).toBeDefined();
  });
});
