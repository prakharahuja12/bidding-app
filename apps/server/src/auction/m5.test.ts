import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../db/schema.js";
import { generateLoginCode, hashLoginCode } from "../http/auth-crypto.js";
import { buildServer } from "../index.js";
import { placeBid } from "./bids.js";
import { buildLotQueue } from "./queue.js";
import { finalizeLot, openNextLot } from "./sales.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

describe("M5 Admin Controls (Undo, Override, Manual Assign, Unsold)", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let db: Awaited<ReturnType<typeof buildServer>>["db"];
  let eventId: string;
  let adminToken: string;
  let senior1Id: string;
  let team1Id: string;
  let junior1Id: string;
  let junior2Id: string;
  let junior3Id: string;
  let lot1Id: string;

  beforeAll(async () => {
    const server = await buildServer({ usePglite: true });
    app = server.app;
    db = server.db;
    await migrate(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });

    const [event] = await db
      .insert(schema.events)
      .values({ name: "M5 Event", mode: "live" })
      .returning();
    eventId = event!.id;

    const [r1] = await db
      .insert(schema.ranks)
      .values([{ eventId, code: "P1", displayLabel: "Tier 1", baseValue: 20, increment: 5, sort: 1 }])
      .returning();

    const adminCode = generateLoginCode();
    await db
      .insert(schema.users)
      .values({ eventId, role: "admin", name: "Admin", codeHash: hashLoginCode(adminCode) });

    const [s1] = await db
      .insert(schema.users)
      .values({ eventId, role: "senior", name: "Senior 1" })
      .returning();
    senior1Id = s1!.id;

    const [t1] = await db
      .insert(schema.teams)
      .values({ eventId, seniorId: senior1Id, capacity: 1, budgetInitial: 100, budgetRemaining: 100 })
      .returning();
    team1Id = t1!.id;

    const [j1] = await db.insert(schema.users).values({ eventId, role: "junior", name: "J1" }).returning();
    const [j2] = await db.insert(schema.users).values({ eventId, role: "junior", name: "J2" }).returning();
    const [j3] = await db.insert(schema.users).values({ eventId, role: "junior", name: "J3" }).returning();
    junior1Id = j1!.id;
    junior2Id = j2!.id;
    junior3Id = j3!.id;

    await db.insert(schema.juniors).values([
      { userId: junior1Id, eventId, rankId: r1!.id },
      { userId: junior2Id, eventId, rankId: r1!.id },
      { userId: junior3Id, eventId, rankId: r1!.id },
    ]);

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { code: adminCode },
    });
    adminToken = loginRes.json<{ token: string }>().token;

    const built = await buildLotQueue(db, eventId, { mode: "RANK_TOP_DOWN" });
    lot1Id = built[0]!.id;
  }, 25000);

  afterAll(async () => {
    await app.close();
  });

  it("T5.3 & T5.4: refuses undo during live bidding, refunds exact price between lots, and enforces override/assign rules", async () => {
    const opened = await openNextLot(db, eventId, { id: senior1Id, role: "admin" });
    expect(opened?.lotId).toBe(lot1Id);

    // Override above maxBid (budget 100, capacity 1 -> maxBid 100; 150 rejected)
    const badOverride = await app.inject({
      method: "POST",
      url: "/api/admin/auction/override",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { lotId: lot1Id, seniorId: senior1Id, amount: 150, reason: "Test over-budget" },
    });
    expect(badOverride.statusCode).toBe(400);

    // Valid bid at 70
    const bidRes = await placeBid(db, eventId, senior1Id, {
      lotId: lot1Id,
      amount: 70,
      clientBidId: "m5-bid-1",
    });
    expect(bidRes.accepted).toBe(true);

    // Undo refused during live BIDDING
    const liveUndo = await app.inject({
      method: "POST",
      url: "/api/admin/auction/undo",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { reason: "Too early" },
    });
    expect(liveUndo.statusCode).toBe(409);

    // Finalize sale at 70 -> budget 30, team capacity 1 is now FULL
    await finalizeLot(db, eventId, lot1Id);

    // Manual assign to full team refused
    const fullAssign = await app.inject({
      method: "POST",
      url: "/api/admin/auction/assign",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { juniorId: junior2Id, teamId: team1Id, reason: "Should fail" },
    });
    expect(fullAssign.statusCode).toBe(400);

    // Undo between lots -> refunds 70 (budget back to 100), voids sale, requeues lot1
    const undoRes = await app.inject({
      method: "POST",
      url: "/api/admin/auction/undo",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { reason: "Misclick" },
    });
    expect(undoRes.statusCode).toBe(200);
    expect(undoRes.json<{ refundedPrice: number }>().refundedPrice).toBe(70);

    const [teamAfterUndo] = await db.select().from(schema.teams).where(eq(schema.teams.id, team1Id));
    expect(teamAfterUndo?.budgetRemaining).toBe(100);
  });

  it("T5.5: opens second round at 50% base for unsold lots", async () => {
    // Open next queued lot and finalize with no bids -> UNSOLD
    const opened = await openNextLot(db, eventId, { id: senior1Id, role: "admin" });
    expect(opened).not.toBeNull();
    await finalizeLot(db, eventId, opened!.lotId);

    const unsoldRes = await app.inject({
      method: "POST",
      url: "/api/admin/auction/unsold",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {},
    });
    expect(unsoldRes.statusCode).toBe(200);
    expect(unsoldRes.json<{ policy: string; requeuedCount: number }>()).toMatchObject({
      policy: "SECOND_ROUND_HALF",
      requeuedCount: 1,
    });

    const round2Lots = await db
      .select()
      .from(schema.lots)
      .where(eq(schema.lots.round, 2));
    expect(round2Lots.length).toBe(1);
    expect(round2Lots[0]?.baseEffective).toBe(10); // 50% of 20
  });
});
