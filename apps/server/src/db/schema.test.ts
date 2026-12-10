import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "./schema.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

describe("M1 DB schema & invariants", () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeAll(async () => {
    client = new PGlite();
    db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
  }, 20000);

  afterAll(async () => {
    await client.close();
  });

  it("enforces negative budget check, double-sale partial unique index, bid idempotency, and append-only audit_log", async () => {
    const [event] = await db
      .insert(schema.events)
      .values({ name: "M1 Fixture Event", mode: "live" })
      .returning();
    expect(event).toBeDefined();
    const eventId = event!.id;

    const [rank] = await db
      .insert(schema.ranks)
      .values({
        eventId,
        code: "P1",
        displayLabel: "Tier 1",
        baseValue: 20,
        increment: 5,
        quickBids: [5, 10, 20],
        sort: 1,
      })
      .returning();
    const rankId = rank!.id;

    const [senior] = await db
      .insert(schema.users)
      .values({ eventId, role: "senior", name: "Vikram" })
      .returning();
    const seniorId = senior!.id;

    const [junior] = await db
      .insert(schema.users)
      .values({ eventId, role: "junior", name: "Aarav", branch: "CSE", skills: ["React"] })
      .returning();
    const juniorId = junior!.id;

    await db.insert(schema.juniors).values({ userId: juniorId, eventId, rankId });

    const [team] = await db
      .insert(schema.teams)
      .values({
        eventId,
        seniorId,
        capacity: 5,
        budgetInitial: 150,
        budgetRemaining: 150,
      })
      .returning();
    const teamId = team!.id;

    // 1. Negative budget rejected by CHECK constraint
    await expect(
      db.update(schema.teams).set({ budgetRemaining: -1 }).where(eq(schema.teams.id, teamId)),
    ).rejects.toThrow();

    // 2. Lot + bid idempotency
    const [lot] = await db
      .insert(schema.lots)
      .values({ eventId, juniorId, round: 1, position: 1, baseEffective: 20 })
      .returning();
    const lotId = lot!.id;

    await db.insert(schema.bids).values({
      eventId,
      lotId,
      seniorId,
      amount: 20,
      seq: 1,
      clientBidId: "cid-1",
      status: "ACCEPTED",
    });

    await expect(
      db.insert(schema.bids).values({
        eventId,
        lotId,
        seniorId,
        amount: 20,
        seq: 2,
        clientBidId: "cid-1",
        status: "ACCEPTED",
      }),
    ).rejects.toThrow();

    // 3. Double sale rejected by partial unique index
    const [sale1] = await db
      .insert(schema.sales)
      .values({ eventId, lotId, juniorId, teamId, price: 20 })
      .returning();

    await expect(
      db.insert(schema.sales).values({ eventId, lotId, juniorId, teamId, price: 25 }),
    ).rejects.toThrow();

    // Voiding sale1 allows a new active sale
    await db
      .update(schema.sales)
      .set({ voidedAt: new Date(), voidReason: "undo test" })
      .where(eq(schema.sales.id, sale1!.id));

    await expect(
      db.insert(schema.sales).values({ eventId, lotId, juniorId, teamId, price: 25 }),
    ).resolves.toBeDefined();

    // 4. Append-only audit_log rejects UPDATE and DELETE
    const [auditRow] = await db
      .insert(schema.auditLog)
      .values({
        eventId,
        actorId: seniorId,
        actorRole: "senior",
        action: "bid:place",
        payload: { amount: 20 },
      })
      .returning();

    await expect(
      db
        .update(schema.auditLog)
        .set({ action: "tampered" })
        .where(eq(schema.auditLog.id, auditRow!.id)),
    ).rejects.toThrow();

    await expect(
      db.delete(schema.auditLog).where(eq(schema.auditLog.id, auditRow!.id)),
    ).rejects.toThrow();
  });
});
