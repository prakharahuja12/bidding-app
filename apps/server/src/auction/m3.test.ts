import { CLIENT_EVENTS, SERVER_EVENTS } from "@team-auction/shared";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { io as ioClient } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../db/schema.js";
import { generateLoginCode, hashLoginCode } from "../http/auth-crypto.js";
import { SlidingWindowRateLimiter } from "../http/rate-limit.js";
import { buildServer } from "../index.js";
import { placeBid } from "./bids.js";
import { assertLotTransition, IllegalTransitionError } from "./machine.js";
import { buildStateSnapshot } from "./projections.js";
import { buildLotQueue, orderJuniorsForQueue } from "./queue.js";
import { finalizeLot, openNextLot } from "./sales.js";
import { AuctionTimerManager } from "./timer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

describe("M3 Auction Core", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let db: Awaited<ReturnType<typeof buildServer>>["db"];
  let baseUrl: string;
  const fakeNow = 1_700_000_000_000;

  let eventId: string;
  let adminId: string;
  let senior1Id: string;
  let senior2Id: string;
  let senior1Token: string;
  let juniorToken: string;
  let lotIds: string[] = [];

  beforeAll(async () => {
    const server = await buildServer({
      usePglite: true,
      nowMs: () => fakeNow,
      bidLimiter: new SlidingWindowRateLimiter(5, 1000),
    });
    app = server.app;
    db = server.db;
    await migrate(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });
    await app.listen({ port: 0, host: "127.0.0.1" });
    const addr = app.server.address();
    const port = typeof addr === "object" && addr ? addr.port : 4000;
    baseUrl = `http://127.0.0.1:${port}`;

    const [event] = await db
      .insert(schema.events)
      .values({
        name: "M3 Auction",
        mode: "live",
        settings: {
          timerSeconds: 30,
          antiSnipeWindowSeconds: 5,
          antiSnipeExtendSeconds: 3,
          antiSnipeMaxExtensions: 2,
          budgetsVisible: false,
          queueVisible: false,
          orderMode: "SHUFFLED_WITHIN_RANK",
          unsoldPolicy: "SECOND_ROUND_HALF",
          healthyBandMin: 1.3,
          healthyBandMax: 1.8,
          largeBidConfirmThreshold: null,
          autoAdvanceSeconds: 0,
        },
      })
      .returning();
    eventId = event!.id;

    const [r1, r2] = await db
      .insert(schema.ranks)
      .values([
        { eventId, code: "P1", displayLabel: "Tier 1", baseValue: 20, increment: 5, sort: 1 },
        { eventId, code: "P2", displayLabel: "Tier 2", baseValue: 10, increment: 5, sort: 2 },
      ])
      .returning();

    const adminCode = generateLoginCode();
    const s1Code = generateLoginCode();
    const s2Code = generateLoginCode();
    const jCode = generateLoginCode();

    const [admin] = await db
      .insert(schema.users)
      .values({ eventId, role: "admin", name: "Admin", codeHash: hashLoginCode(adminCode) })
      .returning();
    adminId = admin!.id;

    const [s1] = await db
      .insert(schema.users)
      .values({ eventId, role: "senior", name: "Senior 1", codeHash: hashLoginCode(s1Code) })
      .returning();
    senior1Id = s1!.id;

    const [s2] = await db
      .insert(schema.users)
      .values({ eventId, role: "senior", name: "Senior 2", codeHash: hashLoginCode(s2Code) })
      .returning();
    senior2Id = s2!.id;

    await db.insert(schema.teams).values([
      { eventId, seniorId: senior1Id, capacity: 3, budgetInitial: 100, budgetRemaining: 100 },
      { eventId, seniorId: senior2Id, capacity: 3, budgetInitial: 100, budgetRemaining: 100 },
    ]);

    const [j1] = await db
      .insert(schema.users)
      .values({ eventId, role: "junior", name: "Junior 1", codeHash: hashLoginCode(jCode) })
      .returning();
    const [j2] = await db
      .insert(schema.users)
      .values({ eventId, role: "junior", name: "Junior 2" })
      .returning();
    const [j3] = await db
      .insert(schema.users)
      .values({ eventId, role: "junior", name: "Junior 3" })
      .returning();

    await db.insert(schema.juniors).values([
      { userId: j1!.id, eventId, rankId: r1!.id },
      { userId: j2!.id, eventId, rankId: r1!.id },
      { userId: j3!.id, eventId, rankId: r2!.id },
    ]);

    const login = async (code: string) => {
      const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { code } });
      return res.json<{ token: string }>().token;
    };
    senior1Token = await login(s1Code);
    juniorToken = await login(jCode);

    const built = await buildLotQueue(db, eventId, { mode: "SHUFFLED_WITHIN_RANK", seed: 77 });
    lotIds = built.map((b) => b.id);
  }, 25000);

  afterAll(async () => {
    await app.close();
  });

  it("T3.1 & T3.2: rejects illegal transitions and builds deterministic rank-grouped queue", async () => {
    await expect(
      assertLotTransition(db, eventId, "SOLD", "BIDDING", { id: adminId, role: "admin" }),
    ).rejects.toThrow(IllegalTransitionError);

    const sample = [
      { juniorId: "a", rankSort: 2, baseValue: 10 },
      { juniorId: "b", rankSort: 1, baseValue: 20 },
      { juniorId: "c", rankSort: 1, baseValue: 20 },
      { juniorId: "d", rankSort: 2, baseValue: 10 },
    ];
    const run1 = orderJuniorsForQueue(sample, "SHUFFLED_WITHIN_RANK", 99);
    const run2 = orderJuniorsForQueue(sample, "SHUFFLED_WITHIN_RANK", 99);
    expect(run1).toEqual(run2);
    expect(run1.slice(0, 2).every((x) => x.rankSort === 1)).toBe(true);
    expect(run1.slice(2, 4).every((x) => x.rankSort === 2)).toBe(true);
  });

  it("T3.3: serializes concurrent equal bids, dedupes clientBidId, rejects leader re-bid", async () => {
    const opened = await openNextLot(db, eventId, { id: adminId, role: "admin" }, { nowMs: fakeNow });
    expect(opened).not.toBeNull();
    const lotId = opened!.lotId;

    // Two seniors bid 20 at the exact same instant
    const [res1, res2] = await Promise.all([
      placeBid(db, eventId, senior1Id, { lotId, amount: 20, clientBidId: "race-1" }, { nowMs: fakeNow + 100 }),
      placeBid(db, eventId, senior2Id, { lotId, amount: 20, clientBidId: "race-2" }, { nowMs: fakeNow + 100 }),
    ]);

    expect(res1.accepted).toBe(true);
    expect(res2.accepted).toBe(false);
    expect(res2.reasonCode).toBe("BELOW_MIN_INCREMENT");

    // Duplicate clientBidId
    const dup = await placeBid(db, eventId, senior1Id, { lotId, amount: 20, clientBidId: "race-1" });
    expect(dup.duplicate).toBe(true);

    // Leader re-bids -> ALREADY_LEADING
    const rebid = await placeBid(
      db,
      eventId,
      senior1Id,
      { lotId, amount: 25, clientBidId: "rebid-1" },
      { nowMs: fakeNow + 200 },
    );
    expect(rebid.accepted).toBe(false);
    expect(rebid.reasonCode).toBe("ALREADY_LEADING");
  });

  it("T3.4: anti-sniping caps at maxExtensions and pause/resume preserves remaining time", async () => {
    const lotId = lotIds[0]!;
    // Currently endsAt = fakeNow + 30_000. Bid inside last 5s (at +28_000) -> extends +3s (ext 1)
    const ext1 = await placeBid(
      db,
      eventId,
      senior2Id,
      { lotId, amount: 25, clientBidId: "ext-1" },
      { nowMs: fakeNow + 28_000 },
    );
    expect(ext1.accepted).toBe(true);
    expect(ext1.timerExtended).toBe(true);
    expect(ext1.extensionsUsed).toBe(1);

    // Bid inside last 5s again (at +30_000, endsAt is +33_000) -> ext 2 (maxExtensions = 2)
    const ext2 = await placeBid(
      db,
      eventId,
      senior1Id,
      { lotId, amount: 30, clientBidId: "ext-2" },
      { nowMs: fakeNow + 30_000 },
    );
    expect(ext2.accepted).toBe(true);
    expect(ext2.timerExtended).toBe(true);
    expect(ext2.extensionsUsed).toBe(2);

    // Bid again inside last 5s (at +32_000, endsAt is +36_000) -> accepted, NOT extended (cap hit!)
    const ext3 = await placeBid(
      db,
      eventId,
      senior2Id,
      { lotId, amount: 35, clientBidId: "ext-3" },
      { nowMs: fakeNow + 32_000 },
    );
    expect(ext3.accepted).toBe(true);
    expect(ext3.timerExtended).toBe(false);

    // Pause at +24_000 (12_000 ms left before +36_000)
    let mockClock = fakeNow + 24_000;
    const tm = new AuctionTimerManager({ nowMs: () => mockClock });
    const paused = await tm.pauseAuction(db, eventId, { id: adminId, role: "admin" }, "Tech check");
    expect(paused.pausedRemainingMs).toBe(12_000);

    // Advance clock by 60s while paused, then resume -> endsAt should be mockClock + 12_000
    mockClock += 60_000;
    const resumed = await tm.resumeAuction(db, eventId, { id: adminId, role: "admin" });
    expect(new Date(resumed.endsAt!).getTime()).toBe(mockClock + 12_000);
    tm.clearAll();
  });

  it("T3.6: per-role projections hide budgets and queue from spectator/junior", async () => {
    const juniorSnap = await buildStateSnapshot(db, eventId, "junior");
    expect(juniorSnap.queue).toBeUndefined();
    expect(juniorSnap.selfBudget).toBeUndefined();
    for (const t of juniorSnap.teams) {
      expect(t.budgetRemaining).toBeUndefined();
    }

    const seniorSnap = await buildStateSnapshot(db, eventId, "senior", senior1Id);
    expect(seniorSnap.queue).toBeUndefined();
    expect(seniorSnap.selfBudget?.budgetRemaining).toBe(100);
    for (const t of seniorSnap.teams) {
      expect(t.budgetRemaining).toBeUndefined();
    }

    const adminSnap = await buildStateSnapshot(db, eventId, "admin", adminId);
    expect(adminSnap.queue).toBeDefined();
    expect(adminSnap.teams[0]?.budgetRemaining).toBe(100);
  });

  it("T3.5 & T3.4 rehydrate: finalizes SOLD lot and UNSOLD lot, rehydrates expired lot on boot", async () => {
    const soldResult = await finalizeLot(db, eventId, lotIds[0]!, { nowMs: fakeNow + 100_000 });
    expect(soldResult?.status).toBe("SOLD");
    expect(soldResult?.sale?.price).toBe(35);

    const [s2Team] = await db
      .select()
      .from(schema.teams)
      .where(eq(schema.teams.seniorId, senior2Id));
    expect(s2Team?.budgetRemaining).toBe(65);

    // Open lot 2 with no bids -> rehydrate after expiry -> UNSOLD
    const opened2 = await openNextLot(db, eventId, { id: adminId, role: "admin" }, { nowMs: fakeNow });
    expect(opened2).not.toBeNull();
    const tm = new AuctionTimerManager({ nowMs: () => fakeNow + 50_000 });
    const rehydrated = await tm.rehydrateOnBoot(db, eventId);
    expect(rehydrated.action).toBe("finalized");
    tm.clearAll();
  });

  it("T3.7: rate limits rapid bid:place floods without affecting other bidders", async () => {
    await openNextLot(db, eventId, { id: adminId, role: "admin" }, { nowMs: Date.now() });

    const socket = ioClient(baseUrl, { auth: { token: senior1Token }, transports: ["websocket"] });
    const rejections: Array<{ code: string }> = [];

    await new Promise<void>((resolve) => {
      socket.on(SERVER_EVENTS.BID_REJECTED, (payload: { code: string }) => {
        rejections.push(payload);
        if (rejections.some((r) => r.code === "RATE_LIMITED")) {
          resolve();
        }
      });
      socket.on("connect", () => {
        for (let i = 0; i < 8; i++) {
          socket.emit(CLIENT_EVENTS.BID_PLACE, {
            lotId: lotIds[2]!,
            amount: 10 + i * 5,
            clientBidId: `flood-${i}`,
          });
        }
      });
    });
    socket.disconnect();
    expect(rejections.some((r) => r.code === "RATE_LIMITED")).toBe(true);

    // Junior snapshot socket still works unaffected
    const jSocket = ioClient(baseUrl, { auth: { token: juniorToken }, transports: ["websocket"] });
    const snap = await new Promise<{ role: string }>((resolve) => {
      jSocket.on(SERVER_EVENTS.STATE_SNAPSHOT, (p: { role: string }) => resolve(p));
      jSocket.on("connect", () => jSocket.emit(CLIENT_EVENTS.STATE_REQUEST, {}));
    });
    jSocket.disconnect();
    expect(snap.role).toBe("junior");
  });
});
