import { EventSettingsSchema } from "@team-auction/shared";
import { eq } from "drizzle-orm";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { events, lots } from "../db/schema.js";
import { buildLotQueue } from "./queue.js";
import { openNextLot, type OpenLotResult } from "./sales.js";
import type { AuctionTimerManager } from "./timer.js";

export async function startOrAdvanceAuction(
  db: AppDb,
  eventId: string,
  actor: { id: string; role: string },
  timerManager: AuctionTimerManager,
): Promise<OpenLotResult | null> {
  const existingLots = await db
    .select({ id: lots.id })
    .from(lots)
    .where(eq(lots.eventId, eventId))
    .limit(1);

  if (existingLots.length === 0) {
    const [event] = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
    const settings = EventSettingsSchema.parse(event?.settings ?? {});
    await buildLotQueue(db, eventId, { mode: settings.orderMode });
  }

  const opened = await openNextLot(db, eventId, actor);
  if (opened) {
    timerManager.armLotTimer(db, eventId, opened.lotId, new Date(opened.endsAt).getTime());
  }
  return opened;
}

export async function endAuction(
  db: AppDb,
  eventId: string,
  actor: { id: string; role: string },
  timerManager: AuctionTimerManager,
): Promise<{ version: number }> {
  timerManager.clearTimer(eventId);
  return db.transaction(async (tx) => {
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .for("update");
    if (!event) throw new Error(`Event ${eventId} not found`);

    const nextVersion = event.version + 1;
    await tx
      .update(events)
      .set({ status: "COMPLETED", pauseReason: null, version: nextVersion })
      .where(eq(events.id, eventId));

    await writeAuditLog(tx as unknown as AppDb, {
      eventId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "admin:auction_ended",
      payload: {},
    });

    return { version: nextVersion };
  });
}
