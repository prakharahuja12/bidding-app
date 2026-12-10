import { and, desc, eq, isNull } from "drizzle-orm";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { events, lots, sales, teams } from "../db/schema.js";
import { globalEventQueue, type EventSerialQueue } from "./serial-queue.js";

export interface UndoSaleResult {
  saleId: string;
  lotId: string;
  teamId: string;
  refundedPrice: number;
  version: number;
}

export class UndoNotAllowedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UndoNotAllowedError";
  }
}

export async function undoLastSale(
  db: AppDb,
  eventId: string,
  actor: { id: string; role: string },
  reason: string,
  queue: EventSerialQueue = globalEventQueue,
): Promise<UndoSaleResult> {
  return queue.enqueue(eventId, async () => {
    return db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .for("update");
      if (!event) throw new Error(`Event ${eventId} not found`);

      // Allowed only between lots or while paused (never during live BIDDING)
      const [biddingLot] = await tx
        .select({ id: lots.id })
        .from(lots)
        .where(and(eq(lots.eventId, eventId), eq(lots.status, "BIDDING")))
        .limit(1);

      if (biddingLot) {
        throw new UndoNotAllowedError("Undo is only allowed between lots or while paused.");
      }

      const [lastSale] = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.eventId, eventId), isNull(sales.voidedAt)))
        .orderBy(desc(sales.soldAt))
        .limit(1)
        .for("update");

      if (!lastSale) {
        throw new UndoNotAllowedError("No active sale to undo.");
      }

      const [team] = await tx
        .select()
        .from(teams)
        .where(eq(teams.id, lastSale.teamId))
        .for("update");

      if (!team) {
        throw new Error(`Team ${lastSale.teamId} not found`);
      }

      await tx
        .update(teams)
        .set({ budgetRemaining: team.budgetRemaining + lastSale.price })
        .where(eq(teams.id, team.id));

      await tx
        .update(sales)
        .set({ voidedAt: new Date(), voidReason: reason })
        .where(eq(sales.id, lastSale.id));

      await tx
        .update(lots)
        .set({
          status: "QUEUED",
          leadingBidId: null,
          openedAt: null,
          endsAt: null,
          pausedRemainingMs: null,
          extensionsUsed: 0,
        })
        .where(eq(lots.id, lastSale.lotId));

      const nextVersion = event.version + 1;
      await tx.update(events).set({ version: nextVersion }).where(eq(events.id, eventId));

      await writeAuditLog(tx as unknown as AppDb, {
        eventId,
        actorId: actor.id,
        actorRole: actor.role,
        action: "admin:undo_last_sale",
        payload: {
          saleId: lastSale.id,
          lotId: lastSale.lotId,
          teamId: lastSale.teamId,
          refundedPrice: lastSale.price,
        },
        reason,
      });

      return {
        saleId: lastSale.id,
        lotId: lastSale.lotId,
        teamId: lastSale.teamId,
        refundedPrice: lastSale.price,
        version: nextVersion,
      };
    });
  });
}
