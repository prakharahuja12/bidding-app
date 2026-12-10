import { EventSettingsSchema } from "@team-auction/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { bids, events, lots, sales, teams, users } from "../db/schema.js";
import { assertAuctionTransition, assertLotTransition } from "./machine.js";
import { globalEventQueue, type EventSerialQueue } from "./serial-queue.js";

export interface OpenLotResult {
  lotId: string;
  juniorId: string;
  endsAt: string;
  version: number;
}

export async function openNextLot(
  db: AppDb,
  eventId: string,
  actor: { id: string; role: string },
  options?: { nowMs?: number | undefined; queue?: EventSerialQueue | undefined },
): Promise<OpenLotResult | null> {
  const queue = options?.queue ?? globalEventQueue;
  return queue.enqueue(eventId, async () => {
    const nowMs = options?.nowMs ?? Date.now();
    return db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .for("update");
      if (!event) throw new Error(`Event ${eventId} not found`);

      await assertAuctionTransition(
        tx as unknown as AppDb,
        eventId,
        event.status,
        "PLAYER_LIVE",
        actor,
      );

      const [nextLot] = await tx
        .select()
        .from(lots)
        .where(and(eq(lots.eventId, eventId), inArray(lots.status, ["QUEUED", "DEFERRED"])))
        .orderBy(asc(lots.position))
        .limit(1)
        .for("update");

      if (!nextLot) {
        return null;
      }

      await assertLotTransition(
        tx as unknown as AppDb,
        eventId,
        nextLot.status,
        "BIDDING",
        actor,
      );

      const settings = EventSettingsSchema.parse(event.settings ?? {});
      const openedAt = new Date(nowMs);
      const endsAt = new Date(nowMs + settings.timerSeconds * 1000);
      const nextVersion = event.version + 1;

      await tx
        .update(lots)
        .set({
          status: "BIDDING",
          openedAt,
          endsAt,
          pausedRemainingMs: null,
          extensionsUsed: 0,
          leadingBidId: null,
        })
        .where(eq(lots.id, nextLot.id));

      await tx
        .update(events)
        .set({ status: "PLAYER_LIVE", pauseReason: null, version: nextVersion })
        .where(eq(events.id, eventId));

      await writeAuditLog(tx as unknown as AppDb, {
        eventId,
        actorId: actor.id,
        actorRole: actor.role,
        action: "lot:opened",
        payload: { lotId: nextLot.id, juniorId: nextLot.juniorId, endsAt: endsAt.toISOString() },
      });

      return {
        lotId: nextLot.id,
        juniorId: nextLot.juniorId,
        endsAt: endsAt.toISOString(),
        version: nextVersion,
      };
    });
  });
}

export interface FinalizeLotResult {
  lotId: string;
  juniorId: string;
  status: "SOLD" | "UNSOLD";
  version: number;
  sale?: {
    saleId: string;
    teamId: string;
    seniorId: string;
    seniorName: string;
    price: number;
    soldAt: string;
  } | undefined;
}

export async function finalizeLot(
  db: AppDb,
  eventId: string,
  lotId: string,
  options?: { nowMs?: number | undefined; queue?: EventSerialQueue | undefined },
): Promise<FinalizeLotResult | null> {
  const queue = options?.queue ?? globalEventQueue;
  return queue.enqueue(eventId, async () => {
    const nowMs = options?.nowMs ?? Date.now();
    return db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .for("update");
      if (!event) return null;

      const [lot] = await tx
        .select()
        .from(lots)
        .where(and(eq(lots.id, lotId), eq(lots.eventId, eventId)))
        .for("update");

      if (!lot || (lot.status !== "BIDDING" && lot.status !== "PAUSED")) {
        return null;
      }

      const nextVersion = event.version + 1;

      if (!lot.leadingBidId) {
        await tx.update(lots).set({ status: "UNSOLD" }).where(eq(lots.id, lot.id));
        await tx
          .update(events)
          .set({ status: "BETWEEN_LOTS", version: nextVersion })
          .where(eq(events.id, eventId));

        await writeAuditLog(tx as unknown as AppDb, {
          eventId,
          actorId: null,
          actorRole: "system",
          action: "lot:unsold",
          payload: { lotId: lot.id, juniorId: lot.juniorId },
        });

        return {
          lotId: lot.id,
          juniorId: lot.juniorId,
          status: "UNSOLD",
          version: nextVersion,
        };
      }

      const [winningBid] = await tx
        .select()
        .from(bids)
        .where(eq(bids.id, lot.leadingBidId))
        .limit(1);

      if (!winningBid) {
        throw new Error(`Leading bid ${lot.leadingBidId} not found`);
      }

      const [team] = await tx
        .select()
        .from(teams)
        .where(and(eq(teams.eventId, eventId), eq(teams.seniorId, winningBid.seniorId)))
        .for("update");

      if (!team) {
        throw new Error(`Winning team for senior ${winningBid.seniorId} not found`);
      }

      const [seniorUser] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, winningBid.seniorId))
        .limit(1);

      const newBudget = team.budgetRemaining - winningBid.amount;
      if (newBudget < 0) {
        throw new Error("Insufficient budget during finalization");
      }

      await tx
        .update(teams)
        .set({ budgetRemaining: newBudget })
        .where(eq(teams.id, team.id));

      const soldAt = new Date(nowMs);
      const [sale] = await tx
        .insert(sales)
        .values({
          eventId,
          lotId: lot.id,
          juniorId: lot.juniorId,
          teamId: team.id,
          price: winningBid.amount,
          soldAt,
        })
        .returning();

      await tx.update(lots).set({ status: "SOLD" }).where(eq(lots.id, lot.id));
      await tx
        .update(events)
        .set({ status: "BETWEEN_LOTS", version: nextVersion })
        .where(eq(events.id, eventId));

      await writeAuditLog(tx as unknown as AppDb, {
        eventId,
        actorId: winningBid.seniorId,
        actorRole: "system",
        action: "lot:sold",
        payload: {
          lotId: lot.id,
          juniorId: lot.juniorId,
          teamId: team.id,
          price: winningBid.amount,
        },
      });

      return {
        lotId: lot.id,
        juniorId: lot.juniorId,
        status: "SOLD",
        version: nextVersion,
        sale: {
          saleId: sale!.id,
          teamId: team.id,
          seniorId: winningBid.seniorId,
          seniorName: seniorUser?.name ?? "Senior",
          price: winningBid.amount,
          soldAt: soldAt.toISOString(),
        },
      };
    });
  });
}
