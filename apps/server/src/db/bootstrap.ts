import { and, eq } from "drizzle-orm";
import { hashLoginCode } from "../http/auth-crypto.js";
import type { AppDb } from "./client.js";
import { events, ranks, users } from "./schema.js";

/**
 * Seeds the initial live event, default tiers, and an admin user from
 * ADMIN_BOOTSTRAP_CODE if no live event/admin exists yet.
 * Never logs the plaintext code.
 */
export async function ensureBootstrapAdmin(db: AppDb): Promise<void> {
  const bootstrapCode = process.env["ADMIN_BOOTSTRAP_CODE"]?.trim();
  if (!bootstrapCode || bootstrapCode.length < 4) {
    return;
  }

  const existingEvent = await db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.mode, "live"))
    .limit(1);

  let eventId = existingEvent[0]?.id;
  if (!eventId) {
    const [created] = await db
      .insert(events)
      .values({ name: "Team Auction 2026", mode: "live" })
      .returning();
    eventId = created!.id;

    await db.insert(ranks).values([
      {
        eventId,
        code: "P1",
        displayLabel: "Tier 1",
        baseValue: 100,
        increment: 10,
        quickBids: [10, 20, 50],
        sort: 1,
      },
      {
        eventId,
        code: "P2",
        displayLabel: "Tier 2",
        baseValue: 80,
        increment: 10,
        quickBids: [10, 20, 50],
        sort: 2,
      },
      {
        eventId,
        code: "P3",
        displayLabel: "Tier 3",
        baseValue: 60,
        increment: 5,
        quickBids: [5, 10, 20],
        sort: 3,
      },
    ]);
  }

  const existingAdmins = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.eventId, eventId), eq(users.role, "admin")));

  const codeHash = hashLoginCode(bootstrapCode);
  if (existingAdmins.length === 0) {
    await db.insert(users).values({
      eventId,
      role: "admin",
      name: "Event Admin",
      codeHash,
    });
  } else {
    await db
      .update(users)
      .set({ codeHash, codeRevokedAt: null })
      .where(and(eq(users.eventId, eventId), eq(users.role, "admin")));
  }
}
