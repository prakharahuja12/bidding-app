import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { events, lots, sales, teams } from "../db/schema.js";
import { placeBid, type PlaceBidResult } from "./bids.js";
import { globalEventQueue, type EventSerialQueue } from "./serial-queue.js";

export class ManualAssignError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ManualAssignError";
  }
}

export async function adminOverrideBid(
  db: AppDb,
  eventId: string,
  actor: { id: string; role: string },
  input: { lotId: string; seniorId: string; amount: number; reason: string },
  options?: { nowMs?: number | undefined; queue?: EventSerialQueue | undefined },
): Promise<PlaceBidResult> {
  await writeAuditLog(db, {
    eventId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "admin:override_attempt",
    payload: { lotId: input.lotId, seniorId: input.seniorId, amount: input.amount },
    reason: input.reason,
  });

  return placeBid(
    db,
    eventId,
    input.seniorId,
    {
      lotId: input.lotId,
      amount: input.amount,
      clientBidId: `override-${randomUUID()}`,
    },
    options,
  );
}

export async function adminManualAssign(
  db: AppDb,
  eventId: string,
  actor: { id: string; role: string },
  input: { juniorId: string; teamId: string; reason: string },
  queue: EventSerialQueue = globalEventQueue,
): Promise<{ saleId: string; version: number }> {
  return queue.enqueue(eventId, async () => {
    return db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .for("update");
      if (!event) throw new Error(`Event ${eventId} not found`);

      const [team] = await tx
        .select()
        .from(teams)
        .where(and(eq(teams.id, input.teamId), eq(teams.eventId, eventId)))
        .for("update");
      if (!team) {
        throw new ManualAssignError("NOT_FOUND", "Target team not found.");
      }

      const activeTeamSales = await tx
        .select({ id: sales.id })
        .from(sales)
        .where(and(eq(sales.teamId, team.id), isNull(sales.voidedAt)));

      if (activeTeamSales.length >= team.capacity) {
        throw new ManualAssignError("TEAM_FULL", "Target team has no open slots.");
      }

      const [existingSale] = await tx
        .select({ id: sales.id })
        .from(sales)
        .where(
          and(
            eq(sales.eventId, eventId),
            eq(sales.juniorId, input.juniorId),
            isNull(sales.voidedAt),
          ),
        )
        .limit(1);

      if (existingSale) {
        throw new ManualAssignError("ALREADY_SOLD", "Junior is already assigned to a team.");
      }

      // Find or create a lot for this manual assignment
      const [existingLot] = await tx
        .select()
        .from(lots)
        .where(and(eq(lots.eventId, eventId), eq(lots.juniorId, input.juniorId)))
        .limit(1);

      let lotId = existingLot?.id;
      if (lotId) {
        await tx.update(lots).set({ status: "SOLD" }).where(eq(lots.id, lotId));
      } else {
        const [newLot] = await tx
          .insert(lots)
          .values({
            eventId,
            juniorId: input.juniorId,
            round: 1,
            position: 9999,
            status: "SOLD",
            baseEffective: 0,
          })
          .returning();
        lotId = newLot!.id;
      }

      const [sale] = await tx
        .insert(sales)
        .values({
          eventId,
          lotId,
          juniorId: input.juniorId,
          teamId: team.id,
          price: 0,
        })
        .returning();

      const nextVersion = event.version + 1;
      await tx.update(events).set({ version: nextVersion }).where(eq(events.id, eventId));

      await writeAuditLog(tx as unknown as AppDb, {
        eventId,
        actorId: actor.id,
        actorRole: actor.role,
        action: "admin:manual_assign",
        payload: { juniorId: input.juniorId, teamId: team.id, saleId: sale!.id },
        reason: input.reason,
      });

      return { saleId: sale!.id, version: nextVersion };
    });
  });
}
